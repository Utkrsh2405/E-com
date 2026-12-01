"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { decryptJson, encryptJson } from "@/lib/crypto";
import { audit, requirePermission } from "@/lib/guard";
import { clearAuthSettingsCache } from "@/lib/auth/settings";
import { getProviderDef, type IntegrationFormState, type SettingField } from "./providers";

const head = z.object({
  category: z.enum(["PAYMENT", "COURIER", "EMAIL", "AUTH", "ANALYTICS"]),
  provider: z.string().min(1).max(50),
  isActive: z.boolean(),
});

function settingSchema(f: SettingField): z.ZodType<string | number | undefined> {
  const blank = z.literal("").transform(() => undefined);
  if (f.type === "select") {
    const s = z.enum(f.options as [string, ...string[]]);
    return f.required ? s : s.optional();
  }
  if (f.type === "number") {
    const n = z.coerce.number().int("Must be a whole number").min(0).max(1_000_000_000);
    return f.required ? n : z.union([blank, n]);
  }
  let t = z.string().trim().max(200);
  if (f.pattern) t = t.regex(new RegExp(f.pattern), "Invalid format");
  return f.required ? t.min(1, "Required") : z.union([blank, t]);
}

export async function saveIntegration(_prev: IntegrationFormState, formData: FormData): Promise<IntegrationFormState> {
  const user = await requirePermission("integrations:manage");

  const parsedHead = head.safeParse({
    category: formData.get("category"),
    provider: formData.get("provider"),
    isActive: formData.get("isActive") === "on",
  });
  if (!parsedHead.success) return { error: "Invalid request" };
  const { category, provider, isActive: formActive } = parsedHead.data;
  const def = getProviderDef(category, provider);
  if (!def) return { error: "Unknown provider" };

  // Settings
  const fieldErrors: Record<string, string> = {};
  const settings: Record<string, string | number> = {};
  for (const f of def.settings) {
    const raw = formData.get(`set.${f.key}`);
    const r = settingSchema(f).safeParse(typeof raw === "string" ? raw : "");
    if (!r.success) fieldErrors[`set.${f.key}`] = r.error.issues[0]?.message ?? "Invalid";
    else if (r.data !== undefined) settings[f.key] = r.data;
  }

  // Credentials: blank = keep existing
  const existing = await db.integrationConfig.findUnique({ where: { provider_category: { provider, category } } });
  let existingCreds: Record<string, string> = {};
  if (existing?.encryptedCredentials) {
    try {
      existingCreds = decryptJson<Record<string, string>>(existing.encryptedCredentials);
    } catch {
      existingCreds = {}; // key rotated/corrupt: require re-entry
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

  // AUTH social providers have no separate switch: saving a complete set of credentials activates them; the
  // per-portal "Show button" switches under Sign-in & accounts decide visibility.
  const isActive =
    category === "AUTH"
      ? def.credentials.every((f) => !f.required || !!merged[f.key]) && def.settings.every((f) => !f.required || settings[f.key] !== undefined)
      : formActive;
  if (isActive && category === "EMAIL" && provider === "console" && process.env.NODE_ENV === "production") {
    return { error: "The developer console driver cannot be activated in production. Configure a real email provider." };
  }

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
  const upsert = () =>
    db.integrationConfig.upsert({
      where: { provider_category: { provider, category } },
      create: { provider, category, encryptedCredentials, settingsJson: settings, isActive },
      update: { encryptedCredentials, settingsJson: settings, isActive },
    });
  // Only one transactional email provider may be active at a time (sendMail picks the active one).
  const row =
    category === "EMAIL" && isActive
      ? await db.$transaction(async (tx) => {
          await tx.integrationConfig.updateMany({ where: { category: "EMAIL", provider: { not: provider } }, data: { isActive: false } });
          return tx.integrationConfig.upsert({
            where: { provider_category: { provider, category } },
            create: { provider, category, encryptedCredentials, settingsJson: settings, isActive },
            update: { encryptedCredentials, settingsJson: settings, isActive },
          });
        })
      : await upsert();

  const prevSettings = (existing?.settingsJson as Record<string, unknown> | null) ?? {};
  await audit(user.id, "integration.save", { type: "IntegrationConfig", id: row.id }, {
    provider,
    category,
    isActive,
    wasActive: existing?.isActive ?? false,
    changedCredentials, // field names only, never values
    changedSettings: def.settings.map((f) => f.key).filter((k) => prevSettings[k] !== settings[k]),
  });

  if (category === "EMAIL") revalidateTag("integrations-email", "max");
  if (category === "AUTH") {
    clearAuthSettingsCache();
    revalidateTag("auth-settings", "max");
    for (const path of ["/login", "/signup", "/admin-login", "/account/login", "/account/signup"]) revalidatePath(path);
  } else if (category === "ANALYTICS") {
    revalidateTag("ads-config", "max");
    revalidatePath("/", "layout");
  }
  revalidatePath("/admin/settings", "layout");
  return { ok: true };
}
