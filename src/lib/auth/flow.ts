// Shared server helpers for the sign-in Server Actions (not itself a "use server" module).
import { headers } from "next/headers";
import { after } from "next/server";
import { db } from "@/lib/db";
import { clientIp } from "@/lib/rate-limit";
import { sendMail, otpEmail } from "@/lib/mail";
import { safeNextPath } from "./redirect";
import { isStaffRoles } from "./permissions-core";

export async function requestIp(): Promise<string> {
  return clientIp(await headers());
}

/** True when the account (primary + extra roles) is staff. Unknown emails are not staff. */
export async function isStaffEmail(email: string): Promise<boolean> {
  const u = await db.user.findUnique({
    where: { email: email.toLowerCase() },
    select: { role: { select: { name: true } }, extraRoles: { select: { role: { select: { name: true } } } } },
  });
  return !!u && isStaffRoles([u.role.name, ...u.extraRoles.map((e) => e.role.name)]);
}

/**
 * Fixed landing target after a successful sign-in; optional same-origin ?next= is validated.
 * Both portals share this: staff always land inside /admin (even when they signed in at /login), customers never do.
 */
export async function landingFor(email: string, next: unknown): Promise<string> {
  const staff = await isStaffEmail(email);
  const fallback = staff ? "/admin" : "/account";
  const target = safeNextPath(next, fallback);
  // Staff only ever land inside the admin area; customers never get sent into it.
  if (staff && !target.startsWith("/admin")) return fallback;
  if (!staff && target.startsWith("/admin")) return fallback;
  return target;
}

/** Send an OTP email after the response (so timing does not depend on delivery or account existence). */
export function sendOtpAfter(email: string, code: string | undefined, purpose: string, ttlMinutes: number) {
  if (!code) return;
  after(async () => {
    const r = await sendMail({ to: email, ...otpEmail(code, purpose, ttlMinutes) });
    if (!r.ok) console.error("[auth] otp mail failed:", r.error);
  });
}

export const GENERIC_CODE_SENT = "If an account exists for that email, we sent a 6-digit code. It can take a minute to arrive.";
export const THROTTLED = "Please wait a minute before requesting another code.";
