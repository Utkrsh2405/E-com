"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { audit, requirePermission } from "@/lib/guard";
import { limitBy } from "@/lib/rate-limit";
import { sendMail } from "@/lib/mail";
import { emitOrderPaid } from "@/lib/events/emitters";
import { onOrderConfirmed } from "@/lib/tracking/order-events";
import { draftInputSchema } from "./draft-calc";
import { quoteDraft, type DraftQuote } from "./draft-quote";
import { finalizeDraft, PAID_METHODS } from "./draft-finalize";
import { appendTimeline } from "./timeline";
import { normalizeTags } from "./tags";
import { orderSummaryEmail } from "./emails";
import { getStoreProfile } from "./store-profile";

type Err = { ok: false; error: string };

export type VariantHit = { variantId: string; title: string; sku: string; pricePaise: number; stock: number; tracked: boolean };
export type CustomerHit = { id: string; name: string | null; email: string; phone: string | null };

/** Live recomputation for the builder. Pure read: no writes. */
export async function quoteDraftAction(payload: unknown): Promise<DraftQuote | Err> {
  const user = await requirePermission("draft-orders:write");
  if (!(await limitBy("draft-quote", user.id, 240, 60))) return { ok: false, error: "Slow down a little and retry." };
  const parsed = draftInputSchema.safeParse(payload);
  if (!parsed.success) return { ok: false, error: "Some fields are invalid." };
  return quoteDraft(parsed.data);
}

export async function searchVariantsAction(q: string): Promise<VariantHit[]> {
  const user = await requirePermission("draft-orders:write");
  if (!(await limitBy("draft-search", user.id, 120, 60))) return [];
  const term = String(q ?? "").trim().slice(0, 60);
  if (term.length < 2) return [];
  const rows = await db.productVariant.findMany({
    where: {
      product: { status: { not: "ARCHIVED" } },
      OR: [
        { sku: { contains: term, mode: "insensitive" } },
        { barcode: { contains: term, mode: "insensitive" } },
        { title: { contains: term, mode: "insensitive" } },
        { product: { title: { contains: term, mode: "insensitive" } } },
        { product: { pid: { contains: term, mode: "insensitive" } } },
      ],
    },
    take: 12,
    orderBy: { sku: "asc" },
    select: { id: true, sku: true, title: true, pricePaise: true, stock: true, product: { select: { title: true, trackInventory: true } } },
  });
  return rows.map((v) => ({
    variantId: v.id, sku: v.sku, pricePaise: v.pricePaise, stock: v.stock, tracked: v.product.trackInventory,
    title: v.title ? `${v.product.title} - ${v.title}` : v.product.title,
  }));
}

export async function searchCustomersAction(q: string): Promise<CustomerHit[]> {
  const user = await requirePermission("customers:read");
  if (!user.permissions.includes("draft-orders:write")) return [];
  if (!(await limitBy("draft-cust-search", user.id, 60, 60))) return [];
  const term = String(q ?? "").trim().slice(0, 80);
  if (term.length < 2) return [];
  return db.customer.findMany({
    where: { OR: [{ email: { contains: term, mode: "insensitive" } }, { name: { contains: term, mode: "insensitive" } }, { phone: { contains: term } }] },
    take: 8,
    orderBy: { createdAt: "desc" },
    select: { id: true, name: true, email: true, phone: true },
  });
}

/** Creates or updates a draft. Returns the order id on success. Prices/totals are recomputed server-side. */
export async function saveDraftAction(payload: unknown, draftId?: string | null): Promise<{ ok: true; id: string } | Err> {
  const user = await requirePermission("draft-orders:write");
  if (!(await limitBy("draft-save", user.id, 60, 60))) return { ok: false, error: "Too many saves; wait a moment." };
  const parsed = draftInputSchema.safeParse(payload);
  if (!parsed.success) return { ok: false, error: "Some fields are invalid." };
  const input = parsed.data;
  if (input.lines.length === 0 && input.customLines.length === 0) return { ok: false, error: "Add at least one item." };
  if (!input.customer.id && !input.customer.email) return { ok: false, error: "Pick a customer or enter an email address." };

  const q = await quoteDraft(input);
  if (!q.ok) return q;
  if (input.shipping.mode === "rate" && !q.shippingName) return { ok: false, error: "Choose an available shipping rate (the selected one no longer applies)." };

  let existing: { id: string } | null = null;
  if (draftId) {
    existing = await db.order.findFirst({ where: { id: draftId, status: "DRAFT" }, select: { id: true } });
    if (!existing) return { ok: false, error: "This draft was completed or deleted." };
  }

  // Resolve customer (never overwrite an existing customer's details from a draft).
  let customerId = input.customer.id ?? null;
  if (customerId) {
    const c = await db.customer.findUnique({ where: { id: customerId }, select: { id: true } });
    if (!c) return { ok: false, error: "Selected customer no longer exists." };
  } else {
    const email = input.customer.email!;
    const c = await db.customer.upsert({
      where: { email },
      update: {},
      create: { email, name: input.customer.name || null, phone: input.customer.phone || null },
      select: { id: true },
    });
    customerId = c.id;
  }

  const t = q.totals;
  const a = input.address;
  const hasAddress = !!(a.line1 && a.city);
  const overrides = input.lines.flatMap((l) => {
    const line = q.lines.find((x) => x.variantId === l.variantId);
    return l.overridePaise !== undefined && line?.basePaise !== l.overridePaise ? [{ variantId: l.variantId, basePaise: line?.basePaise ?? null, overridePaise: l.overridePaise, reason: l.overrideReason ?? "" }] : [];
  });
  const data = {
    customerId,
    subtotalPaise: t.subtotalPaise,
    shippingPaise: t.shippingPaise,
    taxPaise: t.taxPaise,
    totalPaise: t.totalPaise,
    currency: q.currency,
    discountPaise: t.discountPaise + t.shippingDiscountPaise,
    discountCodes: q.applied.map((x) => x.code).filter((c): c is string => !!c),
    shippingRateName: q.shippingName,
    marketId: q.marketId,
    notes: input.notes || null,
    tags: normalizeTags(input.tags),
    source: "draft",
    shippingAddress: hasAddress ? ({ ...a, line2: a.line2 ?? null } as Prisma.InputJsonValue) : undefined,
    utm: { draft: { input, applied: q.applied.map((x) => ({ discountId: x.discountId, amountPaise: x.amountPaise })), overrides, customLines: input.customLines, manualDiscountPaise: q.manualDiscountPaise, manualDiscount: input.manualDiscount } } as unknown as Prisma.InputJsonValue,
  } satisfies Prisma.OrderUncheckedUpdateInput;
  const items = q.lines.filter((l) => !l.custom).map((l) => ({ variantId: l.variantId!, title: l.title, sku: l.sku, quantity: l.quantity, pricePaise: l.unitPaise }));

  const id = await db.$transaction(async (tx) => {
    if (existing) {
      // Lock + re-check DRAFT inside the tx so a concurrent finalize cannot have its items swapped after stock was taken.
      const lock = await tx.order.updateMany({ where: { id: existing.id, status: "DRAFT" }, data: { notes: data.notes } });
      if (lock.count !== 1) throw new Error("draft-not-open");
      await tx.orderItem.deleteMany({ where: { orderId: existing.id } });
      await tx.order.update({ where: { id: existing.id }, data: { ...data, items: { create: items } } });
      await appendTimeline(existing.id, { by: user.id, type: "edit", text: "Draft updated" }, tx);
      return existing.id;
    }
    const created = await tx.order.create({
      data: { ...data, status: "DRAFT", items: { create: items }, timeline: [{ at: new Date().toISOString(), by: user.id, type: "created", text: "Draft order created" }] },
      select: { id: true },
    });
    return created.id;
  }).catch((e) => {
    if (e instanceof Error && e.message === "draft-not-open") return null;
    throw e;
  });
  if (!id) return { ok: false, error: "This draft was completed or deleted." };
  await audit(user.id, existing ? "draft.update" : "draft.create", { type: "Order", id }, { lines: items.length, overrides: overrides.length });
  revalidatePath("/admin/draft-orders");
  return { ok: true, id };
}

const idSchema = z.string().min(1).max(64);
function backTo(id: string, kind: "ok" | "error", msg: string): never {
  revalidatePath("/admin/draft-orders");
  revalidatePath(`/admin/draft-orders/${id}`);
  redirect(`/admin/draft-orders/${id}?${kind}=${encodeURIComponent(msg)}`);
}
const draftId = (fd: FormData) => {
  const id = idSchema.safeParse(fd.get("id"));
  if (!id.success) redirect("/admin/draft-orders");
  return id.data;
};

export async function sendDraftInvoice(fd: FormData): Promise<void> {
  const user = await requirePermission("draft-orders:write");
  const id = draftId(fd);
  if (!(await limitBy("draft-invoice", `${user.id}:${id}`, 5, 600))) backTo(id, "error", "Too many sends; try again later.");
  const payNote = z.string().trim().max(400).safeParse(String(fd.get("payNote") ?? ""));
  const o = await db.order.findFirst({
    where: { id, status: { in: ["DRAFT", "PENDING"] }, source: "draft" },
    select: {
      number: true, currency: true, subtotalPaise: true, discountPaise: true, shippingPaise: true, taxPaise: true, giftCardPaise: true, totalPaise: true,
      customer: { select: { email: true } }, items: { select: { title: true, sku: true, quantity: true, pricePaise: true } }, utm: true,
    },
  });
  if (!o) redirect("/admin/draft-orders");
  if (!o.customer?.email) backTo(id, "error", "This draft has no customer email.");
  const custom = (((o.utm as { draft?: { customLines?: { title: string; unitPaise: number; quantity: number }[] } } | null)?.draft?.customLines) ?? []).map((c) => ({ title: c.title, sku: "CUSTOM", quantity: c.quantity, pricePaise: c.unitPaise }));
  const store = await getStoreProfile();
  const mail = orderSummaryEmail({ ...o, items: [...o.items, ...custom] }, { kind: "invoice", storeName: store.name, payNote: payNote.success ? payNote.data : undefined });
  const r = await sendMail({ to: o.customer.email, ...mail });
  if (!r.ok) backTo(id, "error", "The email could not be sent. Check your email integration.");
  await appendTimeline(id, { by: user.id, type: "email", text: "Invoice emailed to customer" });
  await audit(user.id, "draft.send_invoice", { type: "Order", id });
  backTo(id, "ok", "Invoice sent.");
}

export async function markDraftPaid(fd: FormData): Promise<void> {
  const user = await requirePermission("draft-orders:write");
  const id = draftId(fd);
  const method = z.enum(PAID_METHODS).safeParse(fd.get("method"));
  const reference = z.string().trim().max(80).safeParse(String(fd.get("reference") ?? ""));
  if (!method.success || !reference.success) backTo(id, "error", "Choose cash, bank or UPI and enter a short reference.");
  const r = await finalizeDraft({ orderId: id, userId: user.id, mode: "paid", method: method.data, reference: reference.data });
  if (!r.ok) backTo(id, "error", r.error);
  await audit(user.id, "draft.mark_paid", { type: "Order", id }, { method: method.data });
  emitOrderPaid(id);
  onOrderConfirmed(id);
  revalidatePath("/admin/orders");
  redirect(`/admin/orders/${id}?ok=${encodeURIComponent("Draft completed and marked paid.")}`);
}

export async function completeDraftPending(fd: FormData): Promise<void> {
  const user = await requirePermission("draft-orders:write");
  const id = draftId(fd);
  const r = await finalizeDraft({ orderId: id, userId: user.id, mode: "pending" });
  if (!r.ok) backTo(id, "error", r.error);
  await audit(user.id, "draft.complete_pending", { type: "Order", id });
  revalidatePath("/admin/orders");
  redirect(`/admin/orders/${id}?ok=${encodeURIComponent("Draft completed. Payment is pending.")}`);
}

export async function deleteDraft(fd: FormData): Promise<void> {
  const user = await requirePermission("draft-orders:write");
  const id = draftId(fd);
  const res = await db.order.deleteMany({ where: { id, status: "DRAFT" } });
  if (res.count === 0) backTo(id, "error", "Only open drafts can be deleted.");
  await audit(user.id, "draft.delete", { type: "Order", id });
  revalidatePath("/admin/draft-orders");
  redirect("/admin/draft-orders?ok=" + encodeURIComponent("Draft deleted."));
}
