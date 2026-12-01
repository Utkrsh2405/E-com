import { createHmac, timingSafeEqual } from "node:crypto";

export const REDIRECT_TOKEN_HEADER = "x-internal-redirect-token";

/** Shared secret between proxy and the lookup route, derived from AUTH_SECRET (never sent anywhere but self). */
export function redirectToken(): string | null {
  const secret = process.env.AUTH_SECRET;
  if (!secret) return null;
  return createHmac("sha256", secret).update("redirect-lookup:v1").digest("hex");
}

export function tokenMatches(given: string | null): boolean {
  const expected = redirectToken();
  if (!expected || !given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
