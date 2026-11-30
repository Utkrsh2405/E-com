"use server";

import { after } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { db } from "@/lib/db";
import { getAuthSettings } from "@/lib/auth/settings";
import { issueOtp, verifyOtp } from "@/lib/auth/otp";
import { validatePasswordPolicy } from "@/lib/auth/password";
import { isMailConfigured, passwordChangedEmail, sendMail } from "@/lib/mail";
import { GENERIC_CODE_SENT, THROTTLED, requestIp, sendOtpAfter } from "@/lib/auth/flow";

export type ResetRequestState = { step: "email" | "code"; email?: string; error?: string; notice?: string; sentAt?: number };
export type ResetState = { error?: string; done?: boolean };

const emailSchema = z.string().trim().toLowerCase().email().max(254);

/** Always answers the same way for known and unknown emails. */
export async function requestReset(_prev: ResetRequestState, formData: FormData): Promise<ResetRequestState> {
  const parsed = emailSchema.safeParse(formData.get("email"));
  if (!parsed.success) return { step: "email", error: "Enter a valid email address." };
  const email = parsed.data;
  if (!(await isMailConfigured())) return { step: "email", error: "Password reset by email is not available right now. Contact support." };
  const settings = await getAuthSettings();
  const user = await db.user.findUnique({ where: { email }, select: { isActive: true } });
  const r = await issueOtp(email, "RESET_PASSWORD", {
    ip: await requestIp(),
    ttlMinutes: settings.otpTtlMinutes,
    eligible: !!user?.isActive,
  });
  if (r.status === "throttled") return { step: "code", email, error: THROTTLED };
  sendOtpAfter(email, r.code, "RESET_PASSWORD", settings.otpTtlMinutes);
  return { step: "code", email, notice: GENERIC_CODE_SENT, sentAt: Date.now() };
}

export async function resetPassword(_prev: ResetState, formData: FormData): Promise<ResetState> {
  const email = emailSchema.safeParse(formData.get("email"));
  const code = String(formData.get("code") ?? "").replace(/\s/g, "");
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  if (!email.success || !/^\d{6}$/.test(code)) return { error: "Enter the 6-digit code from your email." };
  const settings = await getAuthSettings();
  const policy = validatePasswordPolicy(password, settings.minPasswordLength);
  if (policy) return { error: policy };
  if (password !== confirm) return { error: "Passwords do not match." };

  // Policy is checked first so a typo does not burn the code.
  const ok = await verifyOtp(email.data, "RESET_PASSWORD", code, { ip: await requestIp() });
  const generic = { error: "That code is invalid or has expired. Request a new one." };
  if (!ok) return generic;
  const user = await db.user.findUnique({ where: { email: email.data }, select: { id: true, isActive: true, emailVerifiedAt: true } });
  if (!user?.isActive) return generic;

  const now = new Date();
  await db.user.update({
    where: { id: user.id },
    data: {
      passwordHash: await bcrypt.hash(password, 12),
      passwordChangedAt: now, // ends every existing session within the revalidation window
      emailVerifiedAt: user.emailVerifiedAt ?? now, // the code proved mailbox ownership
    },
  });
  await db.auditLog.create({ data: { userId: user.id, action: "auth.password_reset" } }).catch(() => {});
  after(async () => {
    await sendMail({ to: email.data, ...passwordChangedEmail() }).catch(() => {});
  });
  return { done: true };
}
