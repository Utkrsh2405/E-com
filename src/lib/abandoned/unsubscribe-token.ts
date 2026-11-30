import { createHmac, timingSafeEqual } from "node:crypto";

// PURE signed unsubscribe tokens: base64url(email) "." base64url(HMAC-SHA256("unsub:v1:" + email)).
// The secret is injected by the caller so this stays unit-testable. Verification is constant-time and
// every failure is indistinguishable (returns null).

const EMAIL_RE = /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/;

export const normalizeEmail = (e: string) => e.trim().toLowerCase();
export const isEmail = (e: string) => e.length <= 254 && EMAIL_RE.test(e);

function mac(email: string, secret: string): Buffer {
  return createHmac("sha256", secret).update(`unsub:v1:${email}`).digest();
}

export function signUnsubscribeToken(email: string, secret: string): string {
  const e = normalizeEmail(email);
  return `${Buffer.from(e, "utf8").toString("base64url")}.${mac(e, secret).toString("base64url")}`;
}

/** Returns the normalized email, or null for anything malformed/forged. */
export function verifyUnsubscribeToken(token: string, secret: string): string | null {
  if (typeof token !== "string" || token.length > 400 || !secret) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  let email: string;
  try {
    email = Buffer.from(parts[0], "base64url").toString("utf8");
  } catch {
    return null;
  }
  const given = Buffer.from(parts[1], "base64url");
  const expected = mac(email, secret);
  // Compare fixed-length digests; a length mismatch (malformed) still does one comparison on equal-sized buffers.
  const ok = given.length === expected.length && timingSafeEqual(given, expected);
  if (!ok || email !== normalizeEmail(email) || !isEmail(email)) return null;
  return email;
}
