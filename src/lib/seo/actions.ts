"use server";

import { redirect } from "next/navigation";
import { revalidatePath, revalidateTag } from "next/cache";
import { db } from "@/lib/db";
import { audit, requirePermission } from "@/lib/guard";
import {
  ROBOTS_SLUG,
  SEO_DEFAULTS_SLUG,
  normalizePath,
  redirectSchema,
  robotsSchema,
  seoDefaultsSchema,
  type FormState,
} from "./schema";

function fieldErrors(issues: { path: PropertyKey[]; message: string }[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const i of issues) out[String(i.path[0] ?? "_")] ??= i.message;
  return out;
}

async function saveSystemPage(slug: string, jsonBlocks: object) {
  return db.pageLayout.upsert({
    where: { type_slug: { type: "CUSTOM_PAGE", slug } },
    // isPublished stays false so these system rows never surface as public pages.
    create: { type: "CUSTOM_PAGE", slug, templateId: "system", jsonBlocks, isPublished: false },
    update: { jsonBlocks },
    select: { id: true },
  });
}

export async function saveSeoDefaults(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requirePermission("seo:write");
  const parsed = seoDefaultsSchema.safeParse({
    siteName: formData.get("siteName") ?? "",
    defaultOgImage: formData.get("defaultOgImage") ?? "",
    orgName: formData.get("orgName") ?? "",
    orgLogo: formData.get("orgLogo") ?? "",
    sameAs: formData.get("sameAs") ?? "",
  });
  if (!parsed.success) return { error: "Please fix the highlighted fields", fieldErrors: fieldErrors(parsed.error.issues) };
  const row = await saveSystemPage(SEO_DEFAULTS_SLUG, parsed.data);
  await audit(user.id ?? null, "seo.defaults.update", { type: "PageLayout", id: row.id }, { fields: Object.keys(parsed.data) });
  revalidateTag("seo", "max");
  revalidatePath("/admin/seo");
  return { ok: "Saved" };
}

export async function saveRobots(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requirePermission("seo:write");
  const parsed = robotsSchema.safeParse({ body: formData.get("body") ?? "" });
  if (!parsed.success) return { error: "Invalid robots.txt", fieldErrors: fieldErrors(parsed.error.issues) };
  const row = await saveSystemPage(ROBOTS_SLUG, { body: parsed.data.body });
  await audit(user.id ?? null, "seo.robots.update", { type: "PageLayout", id: row.id }, { length: parsed.data.body.length });
  revalidateTag("seo", "max");
  revalidatePath("/admin/seo");
  return { ok: "Saved" };
}

// ---- Redirects ----

function bustRedirects() {
  revalidateTag("redirects", "max");
  revalidatePath("/admin/redirects");
}

export async function saveRedirect(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requirePermission("seo:write");
  const parsed = redirectSchema.safeParse({
    id: formData.get("id") || undefined,
    fromPath: formData.get("fromPath") ?? "",
    toPath: formData.get("toPath") ?? "",
    code: formData.get("code") ?? 301,
  });
  if (!parsed.success) return { error: "Please fix the highlighted fields", fieldErrors: fieldErrors(parsed.error.issues) };
  const { id, fromPath, toPath, code } = parsed.data;

  // Loop / chain detection (relative targets only; absolute https targets leave the site)
  if (toPath.startsWith("/")) {
    const toKey = normalizePath(toPath.split(/[?#]/)[0]);
    if (toKey === fromPath) return { error: "Redirect loop", fieldErrors: { toPath: "Target equals source" } };
    const [chainNext, chainPrev, dupe] = await Promise.all([
      db.redirectRule.findUnique({ where: { fromPath: toKey }, select: { id: true } }),
      db.redirectRule.findFirst({ where: { toPath: fromPath }, select: { id: true } }),
      db.redirectRule.findUnique({ where: { fromPath }, select: { id: true } }),
    ]);
    if (chainNext && chainNext.id !== id) {
      return { error: "Redirect chain", fieldErrors: { toPath: "Target is itself redirected; point at the final URL" } };
    }
    if (chainPrev && chainPrev.id !== id) {
      return { error: "Redirect chain", fieldErrors: { fromPath: "Another rule already redirects to this path; update it to the final URL first" } };
    }
    if (dupe && dupe.id !== id) return { error: "Duplicate", fieldErrors: { fromPath: "A rule for this path already exists" } };
  } else {
    const dupe = await db.redirectRule.findUnique({ where: { fromPath }, select: { id: true } });
    if (dupe && dupe.id !== id) return { error: "Duplicate", fieldErrors: { fromPath: "A rule for this path already exists" } };
  }

  const row = id
    ? await db.redirectRule.update({ where: { id }, data: { fromPath, toPath, code }, select: { id: true } })
    : await db.redirectRule.create({ data: { fromPath, toPath, code }, select: { id: true } });
  await audit(user.id ?? null, id ? "redirect.update" : "redirect.create", { type: "RedirectRule", id: row.id }, { fromPath, toPath, code });
  bustRedirects();
  redirect("/admin/redirects");
}

export async function deleteRedirect(formData: FormData): Promise<void> {
  const user = await requirePermission("seo:write");
  const id = String(formData.get("id") ?? "").slice(0, 64);
  if (!id) return;
  const row = await db.redirectRule.findUnique({ where: { id }, select: { id: true, fromPath: true, toPath: true } });
  if (!row) return;
  await db.redirectRule.delete({ where: { id } });
  await audit(user.id ?? null, "redirect.delete", { type: "RedirectRule", id }, { fromPath: row.fromPath, toPath: row.toPath });
  bustRedirects();
}
