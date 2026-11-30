import { db } from "@/lib/db";
import type { CartLine } from "@/lib/cart/cookie";
import {
  RECOVERY_TTL_MS,
  cartLinesToItems,
  generateRecoveryToken,
  isRecoverable,
  isWellFormedToken,
  itemsToCartLines,
  statusForConsent,
} from "./abandoned-core";

// Abandoned-checkout capture + recovery. Exported for the growth agent: upsertAbandonedCheckout, markRecovered,
// restoreCartFromToken. Consent model (the schema has no consent column): rows captured WITHOUT marketing consent are
// stored as status UNSUBSCRIBED, so growth jobs that email only `status = OPEN` rows never mail them, while the
// cart can still be restored from a link the shopper already holds.

export type UpsertAbandonedInput = {
  email: string;
  lines: CartLine[];
  totalPaise: number;
  currency: string;
  marketingConsent: boolean;
  /** True only when the caller is the authenticated owner of the email; required to re-open UNSUBSCRIBED rows. */
  verifiedOwner?: boolean;
};

export async function upsertAbandonedCheckout(i: UpsertAbandonedInput): Promise<{ id: string; recoveryToken: string } | null> {
  const email = i.email.trim().toLowerCase();
  if (i.lines.length === 0 || email.length > 254) return null;
  const items = cartLinesToItems(i.lines);
  const now = new Date();
  const existing = await db.abandonedCheckout.findFirst({
    where: { email, status: { in: ["OPEN", "UNSUBSCRIBED"] } },
    orderBy: { lastActivityAt: "desc" },
    select: { id: true, recoveryToken: true, status: true },
  });
  if (existing) {
    await db.abandonedCheckout.update({
      where: { id: existing.id },
      data: {
        items,
        totalPaise: i.totalPaise,
        currency: i.currency,
        lastActivityAt: now,
        // New explicit consent may re-open; absence of consent never downgrades an OPEN row.
        ...(i.marketingConsent && i.verifiedOwner === true && existing.status === "UNSUBSCRIBED" ? { status: "OPEN" } : {}),
      },
    });
    return existing;
  }
  const row = await db.abandonedCheckout.create({
    data: {
      email,
      items,
      totalPaise: i.totalPaise,
      currency: i.currency,
      recoveryToken: generateRecoveryToken(),
      status: statusForConsent(i.marketingConsent),
      lastActivityAt: now,
    },
    select: { id: true, recoveryToken: true },
  });
  return row;
}

/** Called when an order is placed: closes every open capture for that email. */
export async function markRecovered(email: string, orderId: string): Promise<void> {
  await db.abandonedCheckout.updateMany({
    where: { email: email.trim().toLowerCase(), status: { in: ["OPEN", "UNSUBSCRIBED"] } },
    data: { status: "RECOVERED", recoveredOrderId: orderId },
  });
}

/**
 * Resolves a recovery token to cart lines. Returns null for unknown/malformed/expired/recovered tokens with no way
 * for the caller to tell which (no enumeration oracle). Expired rows are lazily marked EXPIRED.
 */
export async function restoreCartFromToken(token: string, now: Date = new Date()): Promise<CartLine[] | null> {
  if (!isWellFormedToken(token)) return null;
  const row = await db.abandonedCheckout.findUnique({
    where: { recoveryToken: token },
    select: { id: true, status: true, lastActivityAt: true, recoveryToken: true, items: true },
  });
  if (!row) return null;
  if (!isRecoverable(row, token, now)) {
    if ((row.status === "OPEN" || row.status === "UNSUBSCRIBED") && now.getTime() - row.lastActivityAt.getTime() > RECOVERY_TTL_MS) {
      await db.abandonedCheckout.updateMany({ where: { id: row.id, status: row.status }, data: { status: "EXPIRED" } });
    }
    return null;
  }
  const lines = itemsToCartLines(row.items);
  return lines.length ? lines : null;
}
