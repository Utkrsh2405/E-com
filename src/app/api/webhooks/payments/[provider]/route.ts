import { db } from "@/lib/db";
import { getPaymentAdapter, isPaymentProvider } from "@/lib/payments/registry";
import { aggregateRestock } from "@/lib/payments/settle";
import { releaseOrderBenefits } from "@/lib/checkout/release";
import { logStockChange } from "@/lib/inventory/log";
import { emitOrderPaid } from "@/lib/events/emitters";
import { onOrderConfirmed } from "@/lib/tracking/order-events";
import type { NormalizedPaymentEvent } from "@/lib/payments/types";


const MAX_BODY = 256 * 1024;
const json = (body: Record<string, unknown>, status = 200) => Response.json(body, { status });

export async function POST(req: Request, ctx: { params: Promise<{ provider: string }> }) {
  const { provider } = await ctx.params;
  if (!isPaymentProvider(provider) || provider === "cod") return json({ error: "Not found" }, 404);

  // Raw body is required for signature verification; do not parse before verifying.
  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > MAX_BODY) return json({ error: "Payload too large" }, 413);
  const rawBody = await req.text();
  if (rawBody.length > MAX_BODY) return json({ error: "Payload too large" }, 413);

  let event: NormalizedPaymentEvent | null;
  try {
    const adapter = await getPaymentAdapter(provider);
    event = await adapter.verifyWebhook(rawBody, req.headers);
  } catch {
    // Unverified (or provider inactive/misconfigured): nothing is mutated.
    return json({ error: "Unauthorized" }, 401);
  }
  if (!event) return json({ ok: true, ignored: true });

  try {
    const result = await settle(provider, event);
    if (result.startsWith("orphan:")) {
      await refundOrphanCapture(provider, result.slice(7));
      return json({ ok: true, result: "captured_for_cancelled_order" });
    }
    if (result.startsWith("paid:")) {
      onOrderConfirmed(result.slice(5)); // after the transaction committed
      emitOrderPaid(result.slice(5));
    }
    if (result.startsWith("failed_cancelled:")) {
      await releaseOrderBenefits(result.slice(17)).catch((e) => console.error("releaseOrderBenefits failed", e instanceof Error ? e.message : "unknown"));
      return json({ ok: true, result: "failed_cancelled" });
    }
    return json({ ok: true, result: result.startsWith("paid:") ? "paid" : result });
  } catch (err) {
    console.error(`[payments:${provider}] settle failed`, err instanceof Error ? err.name : "error");
    // 500 so the provider retries; settle is idempotent.
    return json({ error: "Processing failed" }, 500);
  }
}

/** Money arrived for an order that was already cancelled/restocked: refund it automatically. */
async function refundOrphanCapture(provider: string, txnId: string): Promise<void> {
  const txn = await db.paymentTransaction.findUnique({ where: { id: txnId } });
  if (!txn?.providerRef || txn.status !== "CAPTURED") return;
  try {
    const adapter = await getPaymentAdapter(provider);
    const claim = await db.paymentTransaction.updateMany({ where: { id: txn.id, status: "CAPTURED" }, data: { status: "REFUNDED" } });
    if (claim.count === 0) return;
    try {
      await adapter.refund(txn.providerRef, txn.amountPaise);
    } catch (e) {
      await db.paymentTransaction.updateMany({ where: { id: txn.id, status: "REFUNDED" }, data: { status: "CAPTURED" } });
      throw e;
    }
    await db.auditLog.create({
      data: { userId: null, action: "payment.orphan_auto_refund", entityType: "PaymentTransaction", entityId: txn.id, metadata: { provider, orderId: txn.orderId } },
    });
  } catch (e) {
    // Returns 200 to the provider (no retry); this log line is the alert for a manual refund.
    console.error(`[payments:${provider}] ORPHAN CAPTURE needs manual refund (txn ${txnId})`, e instanceof Error ? e.message : "error");
  }
}

async function settle(provider: string, event: NormalizedPaymentEvent): Promise<string> {
  return db.$transaction(async (tx) => {
    const txn = await tx.paymentTransaction.findUnique({
      where: { provider_providerRef: { provider, providerRef: event.providerRef } },
    });
    if (!txn) {
      console.warn(`[payments:${provider}] event for unknown providerRef ignored`);
      return "unknown_transaction";
    }
    const raw = event.raw as object;

    if (event.status === "CAPTURED") {
      if (event.amountPaise != null && event.amountPaise !== txn.amountPaise) {
        console.warn(`[payments:${provider}] amount mismatch, not marking paid (txn ${txn.id}, order ${txn.orderId})`);
        return "amount_mismatch";
      }
      const upd = await tx.paymentTransaction.updateMany({
        where: { id: txn.id, status: { in: ["INITIATED", "AUTHORIZED", "FAILED"] } },
        data: { status: "CAPTURED", raw },
      });
      if (upd.count === 0) return "duplicate";
      const ord = await tx.order.updateMany({ where: { id: txn.orderId, status: "PENDING" }, data: { status: "PAID" } });
      if (ord.count === 0) {
        console.error(`[payments:${provider}] captured payment for non-pending order ${txn.orderId} (txn ${txn.id})`);
        const cur = await tx.order.findUnique({ where: { id: txn.orderId }, select: { status: true } });
        // Stock was already released for a cancelled order: the customer must not keep being charged.
        if (cur?.status === "CANCELLED") return `orphan:${txn.id}`;
      }
      return ord.count > 0 ? `paid:${txn.orderId}` : "paid";
    }

    if (event.status === "FAILED") {
      const upd = await tx.paymentTransaction.updateMany({
        where: { id: txn.id, status: { in: ["INITIATED", "AUTHORIZED"] } },
        data: { status: "FAILED", raw },
      });
      if (upd.count === 0) return "duplicate";
      // Cancel + restock only if no other payment attempt is still live for this order.
      const live = await tx.paymentTransaction.count({
        where: { orderId: txn.orderId, id: { not: txn.id }, status: { in: ["INITIATED", "AUTHORIZED", "CAPTURED"] } },
      });
      if (live > 0) return "failed_kept_pending";
      const cancelled = await tx.order.updateMany({
        where: { id: txn.orderId, status: "PENDING" },
        data: { status: "CANCELLED" },
      });
      if (cancelled.count === 0) return "failed";
      const items = await tx.orderItem.findMany({
        where: { orderId: txn.orderId },
        select: { variantId: true, quantity: true },
      });
      const restock = aggregateRestock(items).sort((a, b) => (a.variantId < b.variantId ? -1 : 1));
      const tracked = await tx.productVariant.findMany({
        where: { id: { in: restock.map((r) => r.variantId) }, product: { trackInventory: true } },
        select: { id: true },
      });
      const trackedIds = new Set(tracked.map((v) => v.id));
      for (const r of restock) {
        if (!trackedIds.has(r.variantId)) continue;
        const v = await tx.productVariant.update({ where: { id: r.variantId }, data: { stock: { increment: r.quantity } }, select: { stock: true } });
        await logStockChange(tx, { variantId: r.variantId, delta: r.quantity, reason: "order", note: "Payment failed/expired: restock", stockAfter: v.stock });
      }
      return `failed_cancelled:${txn.orderId}`;
    }

    // REFUNDED
    if (event.amountPaise != null && event.amountPaise < txn.amountPaise) {
      console.warn(`[payments:${provider}] partial refund ignored (txn ${txn.id})`);
      return "partial_refund";
    }
    const upd = await tx.paymentTransaction.updateMany({
      where: { id: txn.id, status: "CAPTURED" },
      data: { status: "REFUNDED", raw },
    });
    if (upd.count === 0) return "duplicate";
    await tx.order.updateMany({
      where: { id: txn.orderId, status: { in: ["PAID", "FULFILLED"] } },
      data: { status: "REFUNDED" },
    });
    return "refunded";
  });
}
