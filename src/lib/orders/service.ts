import { releaseOrderBenefits } from "@/lib/checkout/release";
import { db } from "@/lib/db";
import { logStockChange } from "@/lib/inventory/log";
import { aggregateRestock } from "@/lib/payments/settle";

class CapturedPayment extends Error {}

/**
 * Cancels an order that is still PENDING (or PAID when allowPaid) and returns its stock, atomically.
 * Returns false when the order was not in a cancellable state (so stock is never restored twice)
 * or when a payment was captured in the meantime (the transaction rolls back).
 */
export async function cancelAndRestock(
  orderId: string,
  opts: { allowPaid?: boolean; failPayments?: boolean } = {},
): Promise<boolean> {
  try {
    const cancelled = await db.$transaction(async (tx) => {
      const res = await tx.order.updateMany({
        where: { id: orderId, status: { in: opts.allowPaid ? ["PENDING", "PAID"] : ["PENDING"] } },
        data: { status: "CANCELLED" },
      });
      if (res.count === 0) return false;
      const ord = await tx.order.findUniqueOrThrow({ where: { id: orderId }, select: { number: true } });
      // A webhook may have captured money after the caller's check: roll back rather than cancel a paid order.
      const captured = await tx.paymentTransaction.count({
        where: { orderId, status: { in: ["CAPTURED", "AUTHORIZED"] } },
      });
      if (captured > 0) throw new CapturedPayment();
      const items = await tx.orderItem.findMany({ where: { orderId }, select: { variantId: true, quantity: true } });
      const restock = aggregateRestock(items).sort((a, b) => (a.variantId < b.variantId ? -1 : 1));
      const tracked = await tx.productVariant.findMany({
        where: { id: { in: restock.map((r) => r.variantId) }, product: { trackInventory: true } },
        select: { id: true },
      });
      const trackedIds = new Set(tracked.map((v) => v.id));
      // Units already put back by received returns must not be restocked a second time.
      const returned = await tx.inventoryLog.groupBy({
        by: ["variantId"],
        where: { reason: "return", note: { startsWith: `Return for order #${ord.number}` }, variantId: { in: restock.map((r) => r.variantId) } },
        _sum: { delta: true },
      });
      const returnedBy = new Map(returned.map((g) => [g.variantId, g._sum.delta ?? 0]));
      for (const it of restock) {
        if (!trackedIds.has(it.variantId)) continue;
        const qty = Math.max(0, it.quantity - (returnedBy.get(it.variantId) ?? 0));
        if (qty === 0) continue;
        const v = await tx.productVariant.update({ where: { id: it.variantId }, data: { stock: { increment: qty } }, select: { stock: true } });
        await logStockChange(tx, { variantId: it.variantId, delta: qty, reason: "order", note: `Order #${ord.number} cancelled: restock`, stockAfter: v.stock });
      }
      if (opts.failPayments) {
        await tx.paymentTransaction.updateMany({
          where: { orderId, status: "INITIATED" },
          data: { status: "FAILED" },
        });
      }
      return true;
    });
    // Give back gift-card balance and discount usage held by the cancelled order (idempotent).
    if (cancelled) await releaseOrderBenefits(orderId).catch((e) => console.error("releaseOrderBenefits failed", e instanceof Error ? e.message : "unknown"));
    return cancelled;
  } catch (e) {
    if (e instanceof CapturedPayment) return false;
    throw e;
  }
}
