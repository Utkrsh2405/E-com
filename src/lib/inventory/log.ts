import type { Prisma } from "@/generated/prisma/client";

export const STOCK_REASONS = ["manual", "restock", "correction", "return", "order", "import", "damage"] as const;
export type StockReason = (typeof STOCK_REASONS)[number];

export type StockChange = {
  variantId: string;
  delta: number;
  reason: StockReason | (string & {});
  note?: string | null;
  userId?: string | null;
  /** Stock level AFTER the change. When omitted it is read from the variant inside the same transaction. */
  stockAfter?: number | null;
};

/**
 * Record an inventory movement. Call it INSIDE the same transaction that changed ProductVariant.stock
 * (checkout, orders, returns, import may all use it). Never put PII in `note`.
 */
export async function logStockChange(tx: Prisma.TransactionClient, c: StockChange): Promise<void> {
  if (!Number.isFinite(c.delta) || Math.trunc(c.delta) !== c.delta) throw new Error("logStockChange: delta must be an integer");
  let after = c.stockAfter;
  if (after === undefined) {
    const v = await tx.productVariant.findUnique({ where: { id: c.variantId }, select: { stock: true } });
    after = v?.stock ?? null;
  }
  await tx.inventoryLog.create({
    data: {
      variantId: c.variantId,
      delta: c.delta,
      reason: String(c.reason).slice(0, 40),
      note: c.note ? c.note.slice(0, 300) : null,
      userId: c.userId ?? null,
      stockAfter: after,
    },
  });
}
