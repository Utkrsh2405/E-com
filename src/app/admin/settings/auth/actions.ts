"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit, requirePermission } from "@/lib/guard";
import { clearAuthSettingsCache } from "@/lib/auth/settings";
import { normalizeAuthSettings, parseDomainList } from "@/lib/auth/settings-validate";
import type { AuthMethodSettings } from "@/lib/auth/settings-types";

export type AuthFormState = { ok?: boolean; error?: string; fieldErrors?: Record<string, string> } | undefined;

const schema = z.object({
  allowCustomerSignup: z.boolean(),
  requireEmailVerification: z.boolean(),
  custPassword: z.boolean(),
  custOtp: z.boolean(),
  custGoogle: z.boolean(),
  custMeta: z.boolean(),
  staffOtp: z.boolean(),
  staffGoogle: z.boolean(),
  staffMeta: z.boolean(),
  domains: z.string().max(4000),
  otpTtlMinutes: z.coerce.number().int("Whole minutes only").min(5, "Minimum 5").max(30, "Maximum 30"),
  minPasswordLength: z.coerce.number().int("Whole number only").min(8, "Minimum 8").max(64, "Maximum 64"),
});

function flatten(s: AuthMethodSettings): Record<string, unknown> {
  return {
    allowCustomerSignup: s.allowCustomerSignup,
    requireEmailVerification: s.requireEmailVerification,
    "customerMethods.password": s.customerMethods.password,
    "customerMethods.emailOtp": s.customerMethods.emailOtp,
    "customerMethods.google": s.customerMethods.google,
    "customerMethods.meta": s.customerMethods.meta,
    "staffMethods.emailOtp": s.staffMethods.emailOtp,
    "staffMethods.google": s.staffMethods.google,
    "staffMethods.meta": s.staffMethods.meta,
    allowedStaffEmailDomains: s.allowedStaffEmailDomains.join(","),
    otpTtlMinutes: s.otpTtlMinutes,
    minPasswordLength: s.minPasswordLength,
  };
}

export async function saveAuthSettings(_prev: AuthFormState, fd: FormData): Promise<AuthFormState> {
  const user = await requirePermission("integrations:manage");
  const on = (k: string) => fd.get(k) === "on";
  const parsed = schema.safeParse({
    allowCustomerSignup: on("allowCustomerSignup"),
    requireEmailVerification: on("requireEmailVerification"),
    custPassword: on("cust.password"),
    custOtp: on("cust.emailOtp"),
    custGoogle: on("cust.google") || fd.get("quick") === "google",
    custMeta: on("cust.meta") || fd.get("quick") === "meta",
    staffOtp: on("staff.emailOtp"),
    staffGoogle: on("staff.google"),
    staffMeta: on("staff.meta"),
    domains: String(fd.get("domains") ?? ""),
    otpTtlMinutes: fd.get("otpTtlMinutes"),
    minPasswordLength: fd.get("minPasswordLength"),
  });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] = i.message;
    return { error: "Please fix the highlighted fields", fieldErrors };
  }
  const d = parsed.data;
  const { domains, invalid } = parseDomainList(d.domains);
  if (invalid.length) return { error: "Invalid staff domain list", fieldErrors: { domains: `Not valid: ${invalid.slice(0, 5).join(", ")}` } };
  if (!d.custPassword && !d.custOtp && !d.custGoogle && !d.custMeta) {
    return { error: "Enable at least one customer sign-in method." };
  }

  const next: AuthMethodSettings = {
    allowCustomerSignup: d.allowCustomerSignup,
    customerMethods: { password: d.custPassword, emailOtp: d.custOtp, google: d.custGoogle, meta: d.custMeta },
    staffMethods: { password: true, emailOtp: d.staffOtp, google: d.staffGoogle, meta: d.staffMeta },
    allowedStaffEmailDomains: domains,
    requireEmailVerification: d.requireEmailVerification,
    otpTtlMinutes: d.otpTtlMinutes,
    minPasswordLength: d.minPasswordLength,
  };

  const where = { provider_category: { provider: "auth-settings", category: "AUTH" as const } };
  const existing = await db.integrationConfig.findUnique({ where });
  const prev = flatten(normalizeAuthSettings(existing?.settingsJson));
  const cur = flatten(next);
  const changed = Object.keys(cur).filter((k) => prev[k] !== cur[k]);

  const row = await db.integrationConfig.upsert({
    where,
    create: { provider: "auth-settings", category: "AUTH", settingsJson: next, isActive: true },
    update: { settingsJson: next, isActive: true },
  });
  await audit(user.id, "auth.settings.save", { type: "IntegrationConfig", id: row.id }, { changed }); // keys only

  clearAuthSettingsCache();
  revalidateTag("auth-settings", "max");
  for (const path of ["/login", "/signup", "/admin-login", "/account/login", "/account/signup"]) revalidatePath(path);
  revalidatePath("/admin/settings", "layout");
  return { ok: true };
}
