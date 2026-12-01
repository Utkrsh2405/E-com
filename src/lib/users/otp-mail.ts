import { headers } from "next/headers";
import { clientIp } from "@/lib/rate-limit";
import { issueOtp, verifyOtp } from "@/lib/auth/otp";
import { getAuthSettings } from "@/lib/auth/settings";
import { otpEmail, sendMail } from "@/lib/mail";

type Purpose = "RESET_PASSWORD" | "CHANGE_EMAIL";

export async function requestIp(): Promise<string> {
  return clientIp(await headers());
}

/**
 * Issue an OTP for `email` and mail it. Returns "sent" | "throttled" | "mail_failed".
 * `eligible=false` keeps the response shape identical without storing/sending anything.
 */
export async function sendOtpEmail(email: string, purpose: Purpose, eligible = true): Promise<"sent" | "throttled" | "mail_failed"> {
  const settings = await getAuthSettings();
  const ip = await requestIp();
  const res = await issueOtp(email, purpose, { ip, ttlMinutes: settings.otpTtlMinutes, eligible });
  if (res.status === "throttled") return "throttled";
  if (res.code) {
    const sent = await sendMail({ to: email, ...otpEmail(res.code, purpose, settings.otpTtlMinutes) });
    if (!sent.ok) return "mail_failed";
  }
  return "sent";
}

export async function checkOtp(email: string, purpose: Purpose, code: string): Promise<boolean> {
  return verifyOtp(email, purpose, code, { ip: await requestIp() });
}
