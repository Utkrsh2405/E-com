"use server";

import { redirect } from "next/navigation";
import { AuthError } from "next-auth";
import { z } from "zod";
import { signIn, signOut } from "@/auth";
import { db } from "@/lib/db";
import { getAuthSettings } from "@/lib/auth/settings";
import { issueOtp } from "@/lib/auth/otp";
import { isMethodAllowed } from "@/lib/auth/policy";
import { isStaffRoles } from "@/lib/auth/permissions-core";
import { isMailConfigured } from "@/lib/mail";
import { safeNextPath } from "@/lib/auth/redirect";
import { GENERIC_CODE_SENT, THROTTLED, isStaffEmail, landingFor, requestIp, sendOtpAfter } from "@/lib/auth/flow";
import { GENERIC_SIGNIN_ERROR, loginPathFor, parsePortal, portalAdmits, socialRedirectTarget } from "@/lib/auth/portal";

/**
 * Shared by /login (customer portal) and /admin-login (staff portal). The portal comes from a hidden form field, but the
 * only thing a forged value can do is pick the customer portal, which admits everyone and routes staff to /admin anyway.
 * The staff portal is enforced server-side here: a valid non-staff sign-in is rolled back and answered exactly like a
 * wrong password, so the staff form cannot be used to discover which accounts exist.
 */
async function rejectIfNotAllowed(portal: ReturnType<typeof parsePortal>, email: string): Promise<boolean> {
  if (portalAdmits(portal, await isStaffEmail(email))) return false;
  await signOut({ redirect: false });
  return true;
}

export type LoginState = { error?: string; needsVerification?: boolean };
export type CodeState = { step: "email" | "code"; email?: string; error?: string; notice?: string; sentAt?: number };

const emailSchema = z.string().trim().toLowerCase().email().max(254);

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const portal = parsePortal(formData.get("portal"));
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: "Enter your email and password." };
  try {
    await signIn("credentials", { email, password, redirect: false });
  } catch (e) {
    if (e instanceof AuthError) {
      if (portal === "customer" && (e as AuthError & { code?: string }).code === "email_not_verified") {
        return { error: "Please verify your email before signing in.", needsVerification: true };
      }
      return { error: GENERIC_SIGNIN_ERROR };
    }
    throw e;
  }
  if (await rejectIfNotAllowed(portal, email)) return { error: GENERIC_SIGNIN_ERROR };
  redirect(await landingFor(email, formData.get("next")));
}

/** Step 1 of email-code sign-in. Identical response whether or not the account exists. */
export async function requestLoginCode(_prev: CodeState, formData: FormData): Promise<CodeState> {
  const portal = parsePortal(formData.get("portal"));
  const parsed = emailSchema.safeParse(formData.get("email"));
  if (!parsed.success) return { step: "email", error: "Enter a valid email address." };
  const email = parsed.data;
  if (!(await isMailConfigured())) return { step: "email", error: "Email codes are not available right now." };
  const settings = await getAuthSettings();
  const user = await db.user.findUnique({
    where: { email },
    select: { isActive: true, role: { select: { name: true } }, extraRoles: { select: { role: { select: { name: true } } } } },
  });
  const staff = !!user && isStaffRoles([user.role.name, ...user.extraRoles.map((e) => e.role.name)]);
  const eligible = !!user?.isActive && portalAdmits(portal, staff) && isMethodAllowed(settings, staff, "emailOtp", email);
  const r = await issueOtp(email, "LOGIN", { ip: await requestIp(), ttlMinutes: settings.otpTtlMinutes, eligible });
  if (r.status === "throttled") return { step: "code", email, error: THROTTLED, sentAt: undefined };
  sendOtpAfter(email, r.code, "LOGIN", settings.otpTtlMinutes);
  return { step: "code", email, notice: GENERIC_CODE_SENT, sentAt: Date.now() };
}

/** Step 2: verify the 6-digit code and sign in. */
export async function verifyLoginCode(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const portal = parsePortal(formData.get("portal"));
  const email = emailSchema.safeParse(formData.get("email"));
  const code = String(formData.get("code") ?? "").replace(/\s/g, "");
  if (!email.success || !/^\d{6}$/.test(code)) return { error: "Enter the 6-digit code from your email." };
  try {
    await signIn("otp", { email: email.data, code, redirect: false });
  } catch (e) {
    if (e instanceof AuthError) return { error: "That code is invalid or has expired. Request a new one." };
    throw e;
  }
  if (await rejectIfNotAllowed(portal, email.data)) return { error: "That code is invalid or has expired. Request a new one." };
  redirect(await landingFor(email.data, formData.get("next")));
}

const socialSchema = z.object({ provider: z.enum(["google", "facebook"]), portal: z.enum(["staff", "customer"]) });

/** Starts Google / Meta sign-in. Bound to a <form>, so it works without client JS. */
export async function socialLogin(formData: FormData): Promise<void> {
  const p = socialSchema.safeParse({ provider: formData.get("provider"), portal: formData.get("portal") });
  if (!p.success) redirect("/login");
  const back = loginPathFor(p.data.portal);
  const settings = await getAuthSettings();
  const enabled = p.data.provider === "google" ? !!settings.google : !!settings.facebook;
  if (!enabled) redirect(`${back}?error=method_disabled`);
  const fallback = p.data.portal === "staff" ? "/admin" : "/account";
  const redirectTo = safeNextPath(formData.get("next"), fallback);
  // Staff portal: finish through /admin-login/finish, which signs out anyone who is not staff.
  try {
    await signIn(p.data.provider, { redirectTo: socialRedirectTarget(p.data.portal, redirectTo) });
  } catch (e) {
    if (e instanceof AuthError) redirect(`${back}?error=social_failed`);
    throw e; // the redirect to the provider is thrown and must propagate
  }
}
