import { createHash, timingSafeEqual } from "node:crypto";

// IDOR-safe order lookup for the public returns portal. Possessing an order number alone must reveal NOTHING:
// the e-mail on the order must match (constant-time) and every failure looks identical.

const digest = (s: string) => createHash("sha256").update(s.trim().toLowerCase()).digest();

/** Constant-time, case-insensitive e-mail comparison (hashes first so lengths never leak). */
export function emailMatches(a: string, b: string): boolean {
  return timingSafeEqual(digest(a), digest(b));
}

export const LOOKUP_FAILED = "We could not find an order matching those details. Check the order number and the email used at checkout.";

export function parseOrderNumber(v: unknown): number | null {
  const s = String(v ?? "").trim().replace(/^#/, "");
  if (!/^\d{1,9}$/.test(s)) return null;
  const n = Number(s);
  return n > 0 ? n : null;
}

export type LookupOrder = { id: string; customerEmail: string | null };

/**
 * Pure verification with an injected loader (unit-testable). Always performs one comparison, even when the order is
 * missing or has no e-mail, so timing does not reveal which order numbers exist.
 */
export async function verifyOrderLookup(
  load: (number: number) => Promise<LookupOrder | null>,
  numberInput: unknown,
  emailInput: unknown,
): Promise<{ ok: true; orderId: string } | { ok: false; error: string }> {
  const n = parseOrderNumber(numberInput);
  const email = String(emailInput ?? "").trim().slice(0, 254);
  const order = n ? await load(n) : null;
  const target = order?.customerEmail ?? "no-order@invalid.invalid";
  const same = emailMatches(email || "missing@invalid.invalid", target);
  if (!n || !order || !order.customerEmail || !same || !email) return { ok: false, error: LOOKUP_FAILED };
  return { ok: true, orderId: order.id };
}
