import type { OtpPurpose } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { limitBy } from "@/lib/rate-limit";
import {
  OTP_EMAIL_PER_HOUR,
  OTP_IP_PER_HOUR,
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_COOLDOWN_SEC,
  checkOtp,
  derivePepper,
  generateOtpCode,
  hashOtp,
  isValidCodeFormat,
  normalizeEmail,
  otpExpiry,
} from "./otp-core";

type Ctx = { ip: string; ttlMinutes: number };

let pepper: Buffer | null = null;
function getPepper(): Buffer {
  const secret = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is required for OTP hashing");
  return (pepper ??= derivePepper(secret));
}

export type IssueResult = { status: "sent"; code?: string } | { status: "throttled" };

/**
 * Issue a code. Throttling is keyed only by the email/IP (never by whether an account exists), so the
 * response is identical for unknown emails. When `eligible` is false nothing is stored and no code is
 * returned, but the throttle counters still advance and the result still says "sent".
 */
export async function issueOtp(
  rawEmail: string,
  purpose: OtpPurpose,
  ctx: Ctx & { eligible: boolean },
): Promise<IssueResult> {
  const email = normalizeEmail(rawEmail);
  const cooldownOk = await limitBy(`otp:cd:${purpose}`, email, 1, OTP_RESEND_COOLDOWN_SEC);
  const emailOk = await limitBy(`otp:email:${purpose}`, email, OTP_EMAIL_PER_HOUR, 3600);
  const ipOk = await limitBy(`otp:ip`, ctx.ip, OTP_IP_PER_HOUR, 3600);
  if (!cooldownOk || !emailOk || !ipOk) return { status: "throttled" };
  if (!ctx.eligible) {
    // Comparable DB cost so timing does not reveal eligibility.
    await db.otpCode.findFirst({ where: { email, purpose }, select: { id: true } });
    return { status: "sent" };
  }
  const now = new Date();
  const code = generateOtpCode();
  await db.$transaction([
    db.otpCode.updateMany({ where: { email, purpose, consumedAt: null }, data: { consumedAt: now } }),
    db.otpCode.create({
      data: { email, purpose, codeHash: hashOtp(getPepper(), email, purpose, code), expiresAt: otpExpiry(now, ctx.ttlMinutes) },
    }),
  ]);
  // Opportunistic cleanup of old rows.
  void db.otpCode.deleteMany({ where: { createdAt: { lt: new Date(now.getTime() - 24 * 3600_000) } } }).catch(() => {});
  return { status: "sent", code };
}

/** Verify and consume a code. Single use; max 5 wrong attempts per code; throttled per IP and per email. */
export async function verifyOtp(
  rawEmail: string,
  purpose: OtpPurpose,
  rawCode: string,
  ctx: { ip: string },
): Promise<boolean> {
  const email = normalizeEmail(rawEmail);
  const code = rawCode.replace(/\s/g, "");
  if (!(await limitBy("otp:verify:ip", ctx.ip, 40, 600)) || !(await limitBy("otp:verify:email", email, 15, 600))) return false;
  const submitted = hashOtp(getPepper(), email, purpose, isValidCodeFormat(code) ? code : "000000");
  const row = await db.otpCode.findFirst({ where: { email, purpose, consumedAt: null }, orderBy: { createdAt: "desc" } });
  if (!row) return false;
  const now = new Date();
  // Atomically count the attempt first; refuses once the limit is reached.
  const bumped = await db.otpCode.updateMany({
    where: { id: row.id, consumedAt: null, attempts: { lt: OTP_MAX_ATTEMPTS } },
    data: { attempts: { increment: 1 } },
  });
  if (bumped.count !== 1) return false;
  if (checkOtp(row, submitted, now) !== "ok" || !isValidCodeFormat(code)) return false;
  const used = await db.otpCode.updateMany({ where: { id: row.id, consumedAt: null }, data: { consumedAt: now } });
  return used.count === 1;
}
