"use server";

import { z } from "zod";
import { audit, requirePermission } from "@/lib/guard";
import { setSetting } from "@/lib/settings/store";
import { CHECKOUT_CONFIG_KEY, STORE_PROFILE_KEY, checkoutConfigSchema, storeProfileSchema } from "@/lib/store-profile/schema";

export type SaveResult = { ok: true } | { ok: false; errors: string[] };

const issues = (e: z.ZodError) => e.issues.slice(0, 8).map((i) => `${i.path.join(".") || "form"}: ${i.message}`);

export async function saveStoreProfile(input: unknown): Promise<SaveResult> {
  const user = await requirePermission("settings:manage");
  const p = storeProfileSchema.safeParse(input);
  if (!p.success) return { ok: false, errors: issues(p.error) };
  await setSetting(STORE_PROFILE_KEY, p.data);
  await audit(user.id, "settings.store-profile.update", { type: "StoreSetting", id: STORE_PROFILE_KEY }, { fields: Object.keys(p.data) });
  return { ok: true };
}

export async function saveCheckoutConfig(input: unknown): Promise<SaveResult> {
  const user = await requirePermission("settings:manage");
  const p = checkoutConfigSchema.safeParse(input);
  if (!p.success) return { ok: false, errors: issues(p.error) };
  await setSetting(CHECKOUT_CONFIG_KEY, p.data);
  await audit(user.id, "settings.checkout-config.update", { type: "StoreSetting", id: CHECKOUT_CONFIG_KEY }, p.data);
  return { ok: true };
}
