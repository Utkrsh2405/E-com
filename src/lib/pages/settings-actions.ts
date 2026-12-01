"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { audit, requirePermission } from "@/lib/guard";
import { DRAFT_MARKER, idSchema } from "./schema";
import { DEFAULT_PAGE_SETTINGS, metaRowSlug, parsePageSettings, validatePageSettings, type PageSettings } from "./settings-shared";

export type PageSettingsResult<T = object> = ({ ok: true } & T) | { ok: false; error: string };

async function loadPage(idRaw: string) {
  const id = idSchema.safeParse(idRaw);
  if (!id.success) return null;
  const live = await db.pageLayout.findUnique({ where: { id: id.data }, select: { id: true, type: true, slug: true, templateId: true } });
  if (!live || live.templateId === DRAFT_MARKER || (live.type !== "HOME" && live.type !== "CUSTOM_PAGE")) return null;
  if (live.slug?.startsWith("__")) return null; // system rows are not pages
  return live;
}

/** Current SEO settings of a page for the editor panel. Permission: pages:write. */
export async function getPageSettingsForEditor(pageId: string): Promise<PageSettingsResult<{ settings: PageSettings; slug: string | null; isHome: boolean }>> {
  await requirePermission("pages:write");
  const page = await loadPage(pageId);
  if (!page) return { ok: false, error: "Page not found" };
  const slug = page.type === "HOME" ? null : page.slug;
  const row = await db.pageLayout.findUnique({
    where: { type_slug: { type: "CUSTOM_PAGE", slug: metaRowSlug(slug) } },
    select: { jsonBlocks: true },
  });
  return { ok: true, settings: row ? parsePageSettings(row.jsonBlocks) : { ...DEFAULT_PAGE_SETTINGS }, slug, isHome: page.type === "HOME" };
}

/** Validates and stores a page's SEO settings (title, description, share image, noindex). Permission: pages:write. */
export async function savePageSettings(pageId: string, input: unknown): Promise<PageSettingsResult<{ settings: PageSettings }>> {
  const user = await requirePermission("pages:write");
  const page = await loadPage(pageId);
  if (!page) return { ok: false, error: "Page not found" };
  const v = validatePageSettings(input);
  if (!v.ok) return v;
  const slug = page.type === "HOME" ? null : page.slug;
  const key = metaRowSlug(slug);
  const data = v.settings as unknown as Prisma.InputJsonValue;
  const row = await db.pageLayout.upsert({
    where: { type_slug: { type: "CUSTOM_PAGE", slug: key } },
    create: { type: "CUSTOM_PAGE", slug: key, templateId: "pagemeta", jsonBlocks: data, isPublished: false },
    update: { jsonBlocks: data },
    select: { id: true },
  });
  await audit(user.id, "page.settings.update", { type: "PageLayout", id: page.id }, { slug: slug ?? "home", noindex: v.settings.noindex, rowId: row.id });
  revalidateTag("pages", "max");
  revalidateTag(`page:${slug ?? "home"}`, "max");
  revalidatePath(slug === null ? "/" : `/pages/${slug}`);
  revalidatePath("/admin/pages");
  return { ok: true, settings: v.settings };
}
