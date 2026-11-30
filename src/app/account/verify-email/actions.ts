"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { getAuthSettings } from "@/lib/auth/settings";
import { issueOtp, verifyOtp } from "@/lib/auth/otp";
import { isMailConfigured } from "@/lib/mail";
import { clearPendingEmail } from "@/lib/auth/pending";
import { GENERIC_CODE_SENT, THROTTLED, requestIp, sendOtpAfter } from "@/lib/auth/flow";

export type VerifyRequestState = { step: "email" | "code"; email?: string; error?: string; notice?: string; sentAt?: number };
export type VerifyState = { error?: string; done?: boolean };

const emailSchema = z.string().trim().toLowerCase().email().max(254);

export async function requestVerification(_prev: VerifyRequestState, formData: FormData): Promise<VerifyRequestState> {
  const parsed = emailSchema.safeParse(formData.get("email"));
  if (!parsed.success) return { step: "email", error: "Enter a valid email address." };
  const email = parsed.data;
  if (!(await isMailConfigured())) return { step: "email", error: "Email verification is not available right now." };
  const settings = await getAuthSettings();
  const user = await db.user.findUnique({ where: { email }, select: { isActive: true, emailVerifiedAt: true } });
  const r = await issueOtp(email, "VERIFY_EMAIL", {
    ip: await requestIp(),
    ttlMinutes: settings.otpTtlMinutes,
    eligible: !!user?.isActive && !user.emailVerifiedAt,
  });
  if (r.status === "throttled") return { step: "code", email, error: THROTTLED };
  sendOtpAfter(email, r.code, "VERIFY_EMAIL", settings.otpTtlMinutes);
  return { step: "code", email, notice: GENERIC_CODE_SENT, sentAt: Date.now() };
}

export async function confirmVerification(_prev: VerifyState, formData: FormData): Promise<VerifyState> {
  const email = emailSchema.safeParse(formData.get("email"));
  const code = String(formData.get("code") ?? "").replace(/\s/g, "");
  if (!email.success || !/^\d{6}$/.test(code)) return { error: "Enter the 6-digit code from your email." };
  const ok = await verifyOtp(email.data, "VERIFY_EMAIL", code, { ip: await requestIp() });
  const user = ok ? await db.user.findUnique({ where: { email: email.data }, select: { id: true, isActive: true } }) : null;
  if (!ok || !user?.isActive) return { error: "That code is invalid or has expired. Request a new one." };
  await db.user.update({ where: { id: user.id }, data: { emailVerifiedAt: new Date() } });
  await db.auditLog.create({ data: { userId: user.id, action: "auth.email_verified" } }).catch(() => {});
  await clearPendingEmail();
  return { done: true };
}
