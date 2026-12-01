import { randomBytes, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { MAX_LINES, MAX_QTY, type CartLine } from "@/lib/cart/cookie";

// PURE helpers for abandoned-checkout recovery (no DB) so the security-relevant logic is unit-testable.

export const RECOVERY_TTL_MS = 14 * 24 * 60 * 60 * 1000;

/** 32 random bytes -> 43 url-safe chars. */
export const generateRecoveryToken = (): string => randomBytes(32).toString("base64url");

export const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;
export const isWellFormedToken = (t: unknown): t is string => typeof t === "string" && TOKEN_RE.test(t);

/** Constant-time compare of two tokens of any length (length mismatch returns false without a timing oracle on content). */
export function tokensEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  if (x.length !== y.length) return false;
  return timingSafeEqual(x, y);
}

export type RecoveryRow = { status: string; lastActivityAt: Date; recoveryToken: string };

/**
 * A row is recoverable only when it is not RECOVERED/EXPIRED, was active within 14 days and the stored token
 * equals the presented one. All failure modes are deliberately indistinguishable to the caller.
 */
export function isRecoverable(row: RecoveryRow | null, presented: string, now: Date = new Date()): boolean {
  if (!row || !isWellFormedToken(presented)) return false;
  if (!tokensEqual(row.recoveryToken, presented)) return false;
  if (row.status !== "OPEN" && row.status !== "UNSUBSCRIBED") return false; // UNSUBSCRIBED: cart restore only, no emails
  return now.getTime() - row.lastActivityAt.getTime() <= RECOVERY_TTL_MS;
}

const itemsSchema = z
  .array(z.object({ variantId: z.string().min(1).max(64), quantity: z.number().int().min(1).max(MAX_QTY) }))
  .max(MAX_LINES);

/** Stored items JSON -> cart lines (dedupes, clamps; [] for anything malformed). */
export function itemsToCartLines(items: unknown): CartLine[] {
  const p = itemsSchema.safeParse(items);
  if (!p.success) return [];
  const merged = new Map<string, number>();
  for (const i of p.data) merged.set(i.variantId, Math.min(MAX_QTY, (merged.get(i.variantId) ?? 0) + i.quantity));
  return [...merged].map(([v, q]) => ({ v, q }));
}

export const cartLinesToItems = (lines: CartLine[]) => lines.map((l) => ({ variantId: l.v, quantity: l.q }));

/** Consent drives status: only OPEN rows are eligible for marketing emails; no consent -> UNSUBSCRIBED (capture only). */
export const statusForConsent = (marketingConsent: boolean) => (marketingConsent ? "OPEN" : "UNSUBSCRIBED");
