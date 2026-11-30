"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { decryptJson, encryptJson } from "@/lib/crypto";
import { audit, requirePermission } from "@/lib/guard";
import { getProviderDef, providersFor, type IntegrationFormState, type SettingField } from "@/lib/integrations/providers";

// Same behaviour as saveIntegration (src/lib/integrations/actions.ts) but for the ADS category,
// whose zod enum there is limited to PAYMENT/COURIER.
const head = z.object({
  provider: z.string().min(1).max(50),
  isActive: z.boolean(),
});

function settingSchema(f: SettingField): z.ZodType<string | undefined> {
  const blank = z.literal("").transform(() => undefined);
  if (f.type === "select") {
    const s = z.enum(f.options as [string, ...string[]]);
    return f.required ? s : s.optional();
  }
  let t = z.string().trim().max(200);
  if (f.pattern) t = t.regex(new RegExp(f.pattern), "Invalid format");
  return f.required ? t.min(1, "Required") : z.union([blank, t]);
}

export async function saveAdsIntegration(_prev: IntegrationFormState, formData: FormData): Promise<IntegrationFormState> {
  const user = await requirePermission("integrations:manage");
  const parsedHead = head.safeParse({ provider: formData.get("provider"), isActive: formData.get("isActive") === "on" });
  if (!parsedHead.success) return { error: "Invalid request" };
  const { provider, isActive } = parsedHead.data;
  const category = "ADS" as const;
  const def = getProviderDef(category, provider);
  if (!def || !providersFor(category).includes(def)) return { error: "Unknown provider" };

  const fieldErrors: Record<string, string> = {};
  const settings: Record<string, string> = {};
  for (const f of def.settings) {
    const raw = formData.get(`set.${f.key}`);
    const r = settingSchema(f).safeParse(typeof raw === "string" ? raw : "");
    if (!r.success) fieldErrors[`set.${f.key}`] = r.error.issues[0]?.message ?? "Invalid";
    else if (r.data !== undefined) settings[f.key] = r.data;
  }

  const existing = await db.integrationConfig.findUnique({ where: { provider_category: { provider, category } } });
  let existingCreds: Record<string, string> = {};
  if (existing?.encryptedCredentials) {
    try {
      existingCreds = decryptJson<Record<string, string>>(existing.encryptedCredentials);
    } catch {
      existingCreds = {};
    }
  }
  const merged: Record<string, string> = {};
  const changedCredentials: string[] = [];
  for (const f of def.credentials) {
    const raw = formData.get(`cred.${f.key}`);
    const v = z.string().trim().max(1000).safeParse(typeof raw === "string" ? raw : "");
    if (!v.success) {
      fieldErrors[`cred.${f.key}`] = "Too long";
      continue;
    }
    if (v.data) {
      merged[f.key] = v.data;
      if (v.data !== existingCreds[f.key]) changedCredentials.push(f.key);
    } else if (existingCreds[f.key]) {
      merged[f.key] = existingCreds[f.key];
    }
  }
  if (Object.keys(fieldErrors).length) return { error: "Please fix the highlighted fields", fieldErrors };

  if (isActive) {
    const missing = def.credentials.filter((f) => f.required && !merged[f.key]);
    if (missing.length) {
      return {
        error: `Cannot activate ${def.label}: missing ${missing.map((m) => m.label).join(", ")}`,
        fieldErrors: Object.fromEntries(missing.map((m) => [`cred.${m.key}`, "Required to activate"])),
      };
    }
  }

  const encryptedCredentials = def.credentials.length ? encryptJson(merged) : null;
  const row = await db.integrationConfig.upsert({
    where: { provider_category: { provider, category } },
    create: { provider, category, encryptedCredentials, settingsJson: settings, isActive },
    update: { encryptedCredentials, settingsJson: settings, isActive },
  });

  const prevSettings = (existing?.settingsJson as Record<string, unknown> | null) ?? {};
  await audit(user.id, "integration.save", { type: "IntegrationConfig", id: row.id }, {
    provider,
    category,
    isActive,
    wasActive: existing?.isActive ?? false,
    changedCredentials, // names only
    changedSettings: def.settings.map((f) => f.key).filter((k) => prevSettings[k] !== settings[k]),
  });

  revalidateTag("ads-config", "max");
  revalidatePath("/", "layout");
  return { ok: true };
}
