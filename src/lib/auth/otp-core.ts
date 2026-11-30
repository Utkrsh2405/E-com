// Pure OTP helpers (hashing, expiry, attempt limits, cooldown). Clock and pepper are injected for tests.
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";

export const OTP_MAX_ATTEMPTS = 5;
export const OTP_RESEND_COOLDOWN_SEC = 60;
export const OTP_EMAIL_PER_HOUR = 5;
export const OTP_IP_PER_HOUR = 20;

export function generateOtpCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Derive the HMAC pepper from AUTH_SECRET (never stored; codes are only stored as keyed hashes). */
export function derivePepper(secret: string): Buffer {
  return createHmac("sha256", secret).update("otp-pepper:v1").digest();
}

export function hashOtp(pepper: Buffer, email: string, purpose: string, code: string): string {
  return createHmac("sha256", pepper).update(`${normalizeEmail(email)}\n${purpose}\n${code}`).digest("hex");
}

export function constantTimeEqualHex(a: string, b: string): boolean {
  const ba = Buffer.from(a, "hex");
  const bb = Buffer.from(b, "hex");
  if (ba.length !== bb.length || ba.length === 0) return false;
  return timingSafeEqual(ba, bb);
}

export type OtpRowState = { codeHash: string; expiresAt: Date; attempts: number; consumedAt: Date | null };
export type OtpCheck = "ok" | "expired" | "locked" | "consumed" | "mismatch";

/** Decide the outcome of one submitted code against a stored row. */
export function checkOtp(row: OtpRowState, submittedHash: string, now: Date): OtpCheck {
  if (row.consumedAt) return "consumed";
  if (row.expiresAt.getTime() <= now.getTime()) return "expired";
  if (row.attempts >= OTP_MAX_ATTEMPTS) return "locked";
  return constantTimeEqualHex(row.codeHash, submittedHash) ? "ok" : "mismatch";
}

export function otpExpiry(now: Date, ttlMinutes: number): Date {
  const m = Math.min(30, Math.max(5, Math.floor(ttlMinutes) || 10));
  return new Date(now.getTime() + m * 60_000);
}

/** Seconds left before another code may be requested (0 = allowed now). */
export function resendWaitSeconds(lastIssuedAt: Date | null, now: Date, cooldownSec = OTP_RESEND_COOLDOWN_SEC): number {
  if (!lastIssuedAt) return 0;
  const left = Math.ceil((lastIssuedAt.getTime() + cooldownSec * 1000 - now.getTime()) / 1000);
  return Math.max(0, left);
}

export function isValidCodeFormat(code: string): boolean {
  return /^\d{6}$/.test(code);
}
