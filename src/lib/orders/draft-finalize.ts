import { db } from "@/lib/db";
import { Prisma } from "@/generated/prisma/client";
import { redeemDiscounts, DiscountLimitError } from "@/lib/discounts/engine";
import { logStockChange } from "@/lib/inventory/log";
import { appendTimeline } from "./timeline";

export const PAID_METHODS = ["cash", "bank", "upi"] as const;
export type PaidMethod = (typeof PAID_METHODS)[number];

class StockError extends Error {}
class NotDraft extends Error {}

export type FinalizeResult = { ok: true } | { ok: false; error: string };

type DraftMeta = { applied?: { discountId: string; amountPaise: number }[] };
export function readDraftMeta(utm: unknown): DraftMeta {
  const d = utm && typeof utm === "object" ? (utm as Record<string, unknown>).draft : null;
  if (!d || typeof d !== "object") return {};
  const a = (d as Record<string, unknown>).applied;
  if (!Array.isArray(a)) return {};
  return {
    applied: a
      .filter((x): x is { discountId: string; amountPaise: number } => !!x && typeof x.discountId === "string" && Number.isInteger(x.amountPaise))
      .map((x) => ({ discountId: x.discountId, amountPaise: x.amountPaise })),
  };
}

/**
 * Turns a DRAFT into a real order atomically: claims the draft (status guard), decrements tracked stock with a
 * per-row guard (rolls back if anything is short), logs inventory, redeems discount usage and records the manual payment.
 * mode "paid": PAID + a CAPTURED manual PaymentTransaction.  mode "pending": PENDING with paymentMethod "cod"
 * (payment due; "cod" is used so the online-order expiry job never auto-cancels and restocks it).
 */
export async function finalizeDraft(args: {
  orderId: string;
  userId: string;
  mode: "paid" | "pending";
  method?: PaidMethod;
  reference?: string | null;
}): Promise<FinalizeResult> {
  const { orderId, userId } = args;
  const reference = args.reference?.trim().slice(0, 80) || null;
  try {
    await db.$transaction(async (tx) => {
      const claim = await tx.order.updateMany({
        where: { id: orderId, status: "DRAFT" },
        data: args.mode === "paid" ? { status: "PAID", paymentMethod: args.method ?? "cash" } : { status: "PENDING", paymentMethod: "invoice" },
      });
      if (claim.count !== 1) throw new NotDraft();
      const o = await tx.order.findUnique({
        where: { id: orderId },
        select: { number: true, totalPaise: true, utm: true, customer: { select: { email: true } }, items: { select: { variantId: true, quantity: true, title: true } } },
      });
      if (!o) throw new NotDraft();
      if (o.items.length === 0 && o.totalPaise <= 0) throw new StockError("Add at least one item before completing the draft.");

      const qty = new Map<string, { qty: number; title: string }>();
      for (const it of o.items) {
        const cur = qty.get(it.variantId);
        qty.set(it.variantId, { qty: (cur?.qty ?? 0) + it.quantity, title: it.title });
      }
      const ids = [...qty.keys()].sort();
      const variants = ids.length
        ? await tx.productVariant.findMany({ where: { id: { in: ids } }, select: { id: true, allowBackorder: true, product: { select: { trackInventory: true } } } })
        : [];
      const meta = new Map(variants.map((v) => [v.id, v]));
      for (const id of ids) {
        const v = meta.get(id);
        const want = qty.get(id)!;
        if (!v) throw new StockError(`"${want.title}" no longer exists.`);
        if (!v.product.trackInventory) continue;
        const res = await tx.productVariant.updateMany({
          where: v.allowBackorder ? { id } : { id, stock: { gte: want.qty } },
          data: { stock: { decrement: want.qty } },
        });
        if (res.count !== 1) throw new StockError(`"${want.title}" has too little stock left.`);
        await logStockChange(tx, { variantId: id, delta: -want.qty, reason: "order", note: `Draft order #${o.number}`, userId });
      }

      const applied = readDraftMeta(o.utm).applied ?? [];
      if (applied.length) await redeemDiscounts(tx, { orderId, customerEmail: o.customer?.email ?? null, applied });

      if (args.mode === "paid") {
        await tx.paymentTransaction.create({
          data: { orderId, provider: `manual-${args.method ?? "cash"}`, providerRef: reference, status: "CAPTURED", amountPaise: o.totalPaise, raw: { recordedBy: userId } },
        });
      }
      await appendTimeline(
        orderId,
        {
          by: userId,
          type: args.mode === "paid" ? "payment" : "status",
          text: args.mode === "paid" ? `Draft completed and marked paid (${args.method ?? "cash"}${reference ? `, ref ${reference}` : ""})` : "Draft completed with payment pending",
        },
        tx,
      );
    });
    return { ok: true };
  } catch (e) {
    if (e instanceof NotDraft) return { ok: false, error: "This draft was already completed or removed." };
    if (e instanceof StockError) return { ok: false, error: e.message };
    if (e instanceof DiscountLimitError) return { ok: false, error: "The discount code reached its usage limit. Remove the code and retry." };
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return { ok: false, error: "That payment reference was already used." };
    console.error("finalizeDraft failed", e instanceof Error ? e.message : "unknown");
    return { ok: false, error: "Could not complete the draft. Nothing was changed." };
  }
}
