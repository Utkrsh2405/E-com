import { randomUUID } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { audit } from "@/lib/guard";
import { emitOrderRefunded } from "@/lib/events/emitters";
import { loadPaymentAdapter } from "./registry-helpers";
import { canRefund } from "./transitions";
import { parseTimeline, pushTimeline, refundedSoFar } from "./timeline";

/** Pure: validate a refund request against the order total and what was already refunded. */
export function planRefund(
  totalPaise: number,
  alreadyRefundedPaise: number,
  requestedPaise: number | null,
): { ok: true; amountPaise: number; full: boolean } | { ok: false; error: string } {
  const remaining = totalPaise - alreadyRefundedPaise;
  if (remaining <= 0) return { ok: false, error: "This order is already fully refunded." };
  const amount = requestedPaise ?? remaining;
  if (!Number.isInteger(amount) || amount <= 0) return { ok: false, error: "Enter a refund amount greater than zero." };
  if (amount > remaining) return { ok: false, error: "Refund exceeds the remaining refundable amount." };
  return { ok: true, amountPaise: amount, full: amount === remaining };
}

export type RefundResult = { ok: true; amountPaise: number; full: boolean } | { ok: false; error: string };

type Tx = Prisma.TransactionClient;

async function mutateTimeline(orderId: string, fn: (raw: unknown) => unknown, extra?: (tx: Tx) => Promise<void>) {
  await db.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<{ timeline: unknown }[]>`SELECT "timeline" FROM "Order" WHERE id = ${orderId} FOR UPDATE`;
    if (!rows.length) return;
    await tx.order.update({ where: { id: orderId }, data: { timeline: fn(rows[0].timeline) as Prisma.InputJsonValue } });
    if (extra) await extra(tx);
  });
}

/**
 * Partial or full refund. Reserves the amount under a row lock BEFORE calling the provider (so double-clicks and
 * concurrent refunds cannot exceed the order total), finalises on success and releases the reservation on failure.
 * The caller must have checked the permission (orders:refund). `amountPaise = null` refunds the remaining balance.
 */
export async function issueRefund(args: {
  orderId: string;
  amountPaise: number | null;
  userId: string;
  reason: string;
  /** Record a refund done outside the provider (cash/bank). Required when no captured online payment exists. */
  manual?: boolean;
}): Promise<RefundResult> {
  const { orderId, userId } = args;
  const reason = args.reason.trim().slice(0, 200);
  const ref = randomUUID().slice(0, 12);

  const reserved = await db.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "Order" WHERE id = ${orderId} FOR UPDATE`;
    if (!rows.length) return { ok: false as const, error: "Order not found." };
    const o = await tx.order.findUnique({
      where: { id: orderId },
      select: {
        status: true, totalPaise: true, timeline: true,
        payments: { where: { status: { in: ["CAPTURED", "REFUNDED"] } }, select: { id: true, provider: true, providerRef: true, amountPaise: true, status: true }, orderBy: { createdAt: "asc" } },
      },
    });
    if (!o) return { ok: false as const, error: "Order not found." };
    if (!canRefund(o.status)) return { ok: false as const, error: `A ${o.status} order cannot be refunded.` };
    const plan = planRefund(o.totalPaise, refundedSoFar(o.timeline), args.amountPaise);
    if (!plan.ok) return plan;
    const pay = o.payments.find((p) => p.status === "CAPTURED" && p.providerRef) ?? null;
    if (!pay && !args.manual) return { ok: false as const, error: "No captured online payment. Tick 'record manual refund' to log a cash/bank refund." };
    const timeline = pushTimeline(o.timeline, { by: userId, type: "refund", text: `Refund of ${plan.amountPaise} minor units reserved${reason ? `: ${reason}` : ""}`, amountPaise: plan.amountPaise, state: "pending", ref });
    await tx.order.update({ where: { id: orderId }, data: { timeline: timeline as unknown as Prisma.InputJsonValue } });
    return { ok: true as const, plan, pay: args.manual ? null : pay };
  });
  if (!reserved.ok) return reserved;
  const { plan, pay } = reserved;

  let refundRef: string | null = null;
  if (pay?.providerRef) {
    const adapter = await loadPaymentAdapter(pay.provider);
    try {
      if (!adapter) throw new Error("provider inactive");
      ({ refundRef } = await adapter.refund(pay.providerRef, plan.amountPaise));
    } catch (e) {
      console.error("refund failed", pay.provider, e instanceof Error ? e.message : "unknown");
      await mutateTimeline(orderId, (raw) => parseTimeline(raw).filter((t) => !(t.type === "refund" && t.ref === ref)));
      return { ok: false, error: "The payment provider rejected the refund." };
    }
  }

  await mutateTimeline(
    orderId,
    (raw) => {
      const list = parseTimeline(raw).map((t) =>
        t.type === "refund" && t.ref === ref
          ? { ...t, state: "done" as const, text: `${plan.full ? "Refund" : "Partial refund"} issued${pay ? ` via ${pay.provider}` : " (manual)"}${reason ? `: ${reason}` : ""}` }
          : t,
      );
      return list;
    },
    async (tx) => {
      if (plan.full) {
        await tx.order.updateMany({ where: { id: orderId, status: { in: ["PAID", "FULFILLED"] } }, data: { status: "REFUNDED" } });
        if (pay) await tx.paymentTransaction.updateMany({ where: { id: pay.id, status: "CAPTURED" }, data: { status: "REFUNDED" } });
      }
    },
  );
  await audit(userId, plan.full ? "order.refund" : "order.refund_partial", { type: "Order", id: orderId }, {
    amountPaise: plan.amountPaise, manual: !pay, ...(refundRef ? { refundRef } : {}),
  });
  emitOrderRefunded(orderId, plan.amountPaise);
  return { ok: true, amountPaise: plan.amountPaise, full: plan.full };
}
