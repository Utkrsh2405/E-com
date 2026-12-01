import { Prisma } from "@/generated/prisma/client";

export const MAX_QTY = 10_000_000;
export type AdjustMode = "set" | "add" | "subtract";

export type AdjustPlan = { ok: true; mode: "set"; target: number } | { ok: true; mode: "delta"; delta: number } | { ok: false; error: string };

/** Pure validation/normalisation of a requested adjustment (before the atomic DB guard). */
export function planAdjust(mode: AdjustMode, qty: number, allowBackorder: boolean): AdjustPlan {
  if (!Number.isInteger(qty)) return { ok: false, error: "Quantity must be a whole number" };
  if (Math.abs(qty) > MAX_QTY) return { ok: false, error: "Quantity is too large" };
  if (mode === "set") {
    if (qty < 0 && !allowBackorder) return { ok: false, error: "Stock cannot be negative" };
    return { ok: true, mode: "set", target: qty };
  }
  if (qty < 0) return { ok: false, error: "Enter a positive quantity" };
  return { ok: true, mode: "delta", delta: mode === "add" ? qty : -qty };
}

/** Pure: what stock would be after applying a plan to `current` (null when blocked by the no-negative guard). */
export function applyPlan(plan: Extract<AdjustPlan, { ok: true }>, current: number, allowBackorder: boolean): { before: number; after: number; delta: number } | null {
  const after = plan.mode === "set" ? plan.target : current + plan.delta;
  if (after < 0 && !allowBackorder) return null;
  return { before: current, after, delta: after - current };
}

export type AdjustResult = { ok: true; before: number; after: number; delta: number } | { ok: false; error: string };

/**
 * Atomic stock change inside a transaction. The guard lives in the UPDATE itself so concurrent checkouts/edits
 * can never drive stock negative (unless the variant allows backorders). Returns before/after so callers can log.
 */
export async function adjustStockAtomic(tx: Prisma.TransactionClient, variantId: string, plan: Extract<AdjustPlan, { ok: true }>): Promise<AdjustResult> {
  if (plan.mode === "delta") {
    const rows = await tx.$queryRaw<{ after: number }[]>(Prisma.sql`
      UPDATE "ProductVariant" SET "stock" = "stock" + ${plan.delta}
      WHERE "id" = ${variantId} AND ("stock" + ${plan.delta} >= 0 OR "allowBackorder" = true)
      RETURNING "stock" AS "after"`);
    if (!rows.length) {
      const exists = await tx.productVariant.findUnique({ where: { id: variantId }, select: { id: true } });
      return { ok: false, error: exists ? "Not enough stock (backorders are off for this variant)" : "Variant not found" };
    }
    const after = Number(rows[0].after);
    return { ok: true, after, before: after - plan.delta, delta: plan.delta };
  }
  const rows = await tx.$queryRaw<{ before: number; after: number }[]>(Prisma.sql`
    WITH old AS (SELECT "id", "stock" FROM "ProductVariant" WHERE "id" = ${variantId} FOR UPDATE)
    UPDATE "ProductVariant" v SET "stock" = ${plan.target}
    FROM old
    WHERE v."id" = old."id" AND (${plan.target} >= 0 OR v."allowBackorder" = true)
    RETURNING old."stock" AS "before", v."stock" AS "after"`);
  if (!rows.length) {
    const exists = await tx.productVariant.findUnique({ where: { id: variantId }, select: { id: true } });
    return { ok: false, error: exists ? "Stock cannot be negative (backorders are off for this variant)" : "Variant not found" };
  }
  const before = Number(rows[0].before);
  const after = Number(rows[0].after);
  return { ok: true, before, after, delta: after - before };
}
