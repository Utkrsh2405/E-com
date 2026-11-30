"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit, requirePermission } from "@/lib/guard";
import { clientIp, limitBy } from "@/lib/rate-limit";
import { setSetting } from "@/lib/settings/store";
import { MARKETING_CONFIG_KEY, marketingConfigSchema } from "./config";
import { CROSSSELL_KEY, crossSellRulesSchema, MAX_RULES } from "./crosssell-core";
import { isSubscriberEmail, normalizeSubscriberEmail } from "./subscribers-core";
import { removeSubscribers, subscribeEmail } from "./subscribers";

export type FormState = { ok?: string; error?: string } | undefined;

const GENERIC_OK = "Thanks! You are subscribed.";

/** PUBLIC: newsletter signup from the popup. Rate limited per IP and per address; never reveals whether an address exists. */
export async function subscribeNewsletter(_prev: FormState, formData: FormData): Promise<FormState> {
  // Honeypot: real users never fill the hidden "website" field. Pretend success to bots.
  if (String(formData.get("website") ?? "") !== "") return { ok: GENERIC_OK };
  const email = normalizeSubscriberEmail(String(formData.get("email") ?? ""));
  if (!isSubscriberEmail(email)) return { error: "Please enter a valid email address." };
  const ip = clientIp(await headers());
  if (!(await limitBy("newsletter:ip", ip, 10, 3600)) || !(await limitBy("newsletter:email", email, 3, 3600))) {
    return { error: "Too many attempts. Please try again later." };
  }
  try {
    await subscribeEmail(email, "popup");
  } catch {
    return { error: "Could not subscribe right now. Please try again." };
  }
  return { ok: GENERIC_OK };
}

export async function saveMarketingConfig(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requirePermission("settings:manage");
  if (!(await limitBy("marketing:save", user.id, 30, 60))) return { error: "Too many saves, slow down." };
  let raw: unknown;
  try {
    raw = JSON.parse(String(formData.get("payload") ?? "{}"));
  } catch {
    return { error: "Invalid form data" };
  }
  const p = marketingConfigSchema.safeParse(raw);
  if (!p.success) return { error: p.error.issues[0]?.message ?? "Invalid settings" };
  await setSetting(MARKETING_CONFIG_KEY, p.data);
  await audit(user.id, "marketing.config.update", { type: "StoreSetting", id: MARKETING_CONFIG_KEY }, {
    popup: p.data.popup.enabled, freeShippingBar: p.data.freeShippingBar.enabled, reminderBar: p.data.reminderBar.enabled,
  });
  revalidatePath("/admin/marketing", "layout");
  return { ok: "Saved. Changes are live on the storefront." };
}

export async function saveCrossSellRules(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requirePermission("settings:manage");
  if (!(await limitBy("marketing:save", user.id, 30, 60))) return { error: "Too many saves, slow down." };
  let raw: unknown;
  try {
    raw = JSON.parse(String(formData.get("payload") ?? "[]"));
  } catch {
    return { error: "Invalid form data" };
  }
  const p = crossSellRulesSchema.safeParse(raw);
  if (!p.success) return { error: `Rule ${(p.error.issues[0]?.path[0] as number | undefined ?? 0) + 1}: ${p.error.issues[0]?.message ?? "invalid"}` };
  const ids = new Set<string>();
  for (const r of p.data) {
    if (ids.has(r.id)) return { error: "Duplicate rule id" };
    ids.add(r.id);
  }
  if (p.data.length > MAX_RULES) return { error: `At most ${MAX_RULES} rules` };
  await setSetting(CROSSSELL_KEY, p.data);
  await audit(user.id, "marketing.crosssell.update", { type: "StoreSetting", id: CROSSSELL_KEY }, { rules: p.data.length });
  revalidatePath("/admin/marketing/cross-sell");
  return { ok: `Saved ${p.data.length} rule${p.data.length === 1 ? "" : "s"}.` };
}

const q = z.string().trim().max(80);

/** Admin product search for the rule editor (id + title only). */
export async function searchProductsForRules(query: string): Promise<{ id: string; title: string }[]> {
  const user = await requirePermission("settings:manage");
  if (!(await limitBy("marketing:search", user.id, 120, 60))) return [];
  const s = q.safeParse(query);
  if (!s.success) return [];
  return db.product.findMany({
    where: s.data ? { OR: [{ title: { contains: s.data, mode: "insensitive" } }, { slug: { contains: s.data, mode: "insensitive" } }] } : {},
    select: { id: true, title: true },
    orderBy: { title: "asc" },
    take: 12,
  });
}

/** Resolve titles for already-selected product ids (editor hydration). */
export async function productTitles(ids: string[]): Promise<Record<string, string>> {
  await requirePermission("settings:manage");
  const safe = ids.filter((i) => typeof i === "string" && i.length <= 64).slice(0, 300);
  const rows = await db.product.findMany({ where: { id: { in: safe } }, select: { id: true, title: true } });
  return Object.fromEntries(rows.map((r) => [r.id, r.title]));
}

export async function deleteSubscribers(emails: string[]): Promise<FormState> {
  const user = await requirePermission("settings:manage");
  const p = z.array(z.string().max(254)).min(1).max(500).safeParse(emails);
  if (!p.success) return { error: "Select 1-500 subscribers" };
  const n = await removeSubscribers(p.data);
  await audit(user.id, "marketing.subscribers.delete", { type: "StoreSetting", id: "newsletter-subscribers" }, { count: n });
  revalidatePath("/admin/marketing/subscribers");
  return { ok: `Removed ${n} subscriber${n === 1 ? "" : "s"}.` };
}
