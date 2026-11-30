"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit, requirePermission } from "@/lib/guard";
import { limitBy } from "@/lib/rate-limit";
import { sendMail } from "@/lib/mail";
import { logStockChange } from "@/lib/inventory/log";
import { appendTimeline, appendTimelineSafe } from "@/lib/orders/timeline";
import { issueRefund } from "@/lib/orders/refund-core";
import { returnEmail, type ReturnEmailKind } from "@/lib/orders/emails";
import { getStoreProfile } from "@/lib/orders/store-profile";
import { formatMoney, parseMajor } from "@/lib/markets/pricing";
import { canMove, parseReturnItems, RESOLUTIONS, suggestedRefund, type ReturnStatusName } from "./eligibility";

const idSchema = z.string().min(1).max(64);

function back(id: string, kind: "ok" | "error", msg: string): never {
  revalidatePath("/admin/returns");
  revalidatePath(`/admin/returns/${id}`);
  redirect(`/admin/returns/${id}?${kind}=${encodeURIComponent(msg)}`);
}
const idFrom = (fd: FormData) => {
  const id = idSchema.safeParse(fd.get("id"));
  if (!id.success) redirect("/admin/returns");
  return id.data;
};
const noteFrom = (fd: FormData) => String(fd.get("note") ?? "").trim().slice(0, 500);

async function loadReturn(id: string) {
  return db.returnRequest.findUnique({
    where: { id },
    select: {
      id: true, status: true, items: true, note: true, refundPaise: true, orderId: true,
      order: { select: { number: true, currency: true, subtotalPaise: true, discountPaise: true, customer: { select: { email: true } }, items: { select: { id: true, variantId: true, pricePaise: true, quantity: true } } } },
    },
  });
}

async function notify(kind: ReturnEmailKind, r: NonNullable<Awaited<ReturnType<typeof loadReturn>>>, note: string, amount?: string) {
  const to = r.order.customer?.email;
  if (!to) return;
  const store = await getStoreProfile();
  await sendMail({ to, ...returnEmail(kind, { number: r.order.number, storeName: store.name, note, amount }) }).catch(() => undefined);
}

/** Atomically move status (guarded on the current status) and append a note; returns false on a lost race. */
async function transition(id: string, from: string, to: ReturnStatusName, note: string, extra: { resolution?: string } = {}) {
  const res = await db.returnRequest.updateMany({
    where: { id, status: from as ReturnStatusName },
    data: { status: to, ...(note ? { note } : {}), ...(extra.resolution ? { resolution: extra.resolution } : {}) },
  });
  return res.count === 1;
}

export async function approveReturn(fd: FormData): Promise<void> {
  const user = await requirePermission("returns:manage");
  const id = idFrom(fd);
  const note = noteFrom(fd);
  const r = await loadReturn(id);
  if (!r) redirect("/admin/returns");
  if (!canMove(r.status, "APPROVED")) back(id, "error", "Only requested returns can be approved.");
  if (!(await transition(id, r.status, "APPROVED", note))) back(id, "error", "Return changed in the meantime.");
  await appendTimelineSafe(r.orderId, { by: user.id, type: "return", text: "Return approved", ref: id });
  await audit(user.id, "return.approve", { type: "ReturnRequest", id });
  await notify("approved", r, note);
  back(id, "ok", "Return approved and the customer was notified.");
}

export async function rejectReturn(fd: FormData): Promise<void> {
  const user = await requirePermission("returns:manage");
  const id = idFrom(fd);
  const note = noteFrom(fd);
  if (!note) back(id, "error", "Add a note explaining the rejection (shown to the customer).");
  const r = await loadReturn(id);
  if (!r) redirect("/admin/returns");
  if (!canMove(r.status, "REJECTED")) back(id, "error", "Only requested returns can be rejected.");
  if (!(await transition(id, r.status, "REJECTED", note))) back(id, "error", "Return changed in the meantime.");
  await appendTimelineSafe(r.orderId, { by: user.id, type: "return", text: "Return rejected", ref: id });
  await audit(user.id, "return.reject", { type: "ReturnRequest", id });
  await notify("rejected", r, note);
  back(id, "ok", "Return rejected and the customer was notified.");
}

export async function markReturnReceived(fd: FormData): Promise<void> {
  const user = await requirePermission("returns:manage");
  const id = idFrom(fd);
  const restock = fd.get("restock") === "on";
  const note = noteFrom(fd);
  const r = await loadReturn(id);
  if (!r) redirect("/admin/returns");
  if (!canMove(r.status, "RECEIVED") || r.status === "REFUNDED") back(id, "error", "This return cannot be marked received now.");
  const items = parseReturnItems(r.items);
  await db.$transaction(async (tx) => {
    const claim = await tx.returnRequest.updateMany({ where: { id, status: r.status }, data: { status: "RECEIVED", ...(note ? { note } : {}) } });
    if (claim.count !== 1) throw new Error("race");
    if (restock) {
      const byItem = new Map(r.order.items.map((i) => [i.id, i]));
      const per = new Map<string, number>();
      for (const it of items) {
        const oi = byItem.get(it.orderItemId);
        if (oi) per.set(oi.variantId, (per.get(oi.variantId) ?? 0) + it.quantity);
      }
      const variants = await tx.productVariant.findMany({ where: { id: { in: [...per.keys()] } }, select: { id: true, product: { select: { trackInventory: true } } } });
      variants.sort((a, b) => (a.id < b.id ? -1 : 1));
      for (const v of variants) {
        if (!v.product.trackInventory) continue;
        const qty = per.get(v.id)!;
        await tx.productVariant.update({ where: { id: v.id }, data: { stock: { increment: qty } } });
        await logStockChange(tx, { variantId: v.id, delta: qty, reason: "return", note: `Return for order #${r.order.number}`, userId: user.id });
      }
    }
    await appendTimeline(r.orderId, { by: user.id, type: "return", text: `Return received${restock ? " and restocked" : ""}`, ref: id }, tx);
  }).catch((e) => {
    if (e instanceof Error && e.message === "race") back(id, "error", "Return changed in the meantime.");
    throw e;
  });
  await audit(user.id, "return.receive", { type: "ReturnRequest", id }, { restock });
  await notify("received", r, note);
  back(id, "ok", restock ? "Marked received and stock restored." : "Marked received.");
}

/** Refund for a return (full remaining value or a partial amount). Needs returns:manage AND orders:refund. */
export async function refundReturn(fd: FormData): Promise<void> {
  const user = await requirePermission("returns:manage");
  if (!user.permissions.includes("orders:refund")) back(idFrom(fd), "error", "You need the orders:refund permission to issue refunds.");
  const id = idFrom(fd);
  if (!(await limitBy("return-refund", user.id, 20, 60))) back(id, "error", "Too many refund attempts; wait a minute.");
  const r = await loadReturn(id);
  if (!r) redirect("/admin/returns");
  if (!canMove(r.status, "REFUNDED")) back(id, "error", "Approve the return before refunding it.");
  const rawAmount = String(fd.get("amount") ?? "").trim();
  const amount = rawAmount
    ? parseMajor(rawAmount, r.order.currency)
    : suggestedRefund(parseReturnItems(r.items), r.order.items, r.order);
  if (amount === null || amount <= 0) back(id, "error", "Enter a valid refund amount.");
  // Claim the return BEFORE moving money so double-clicks / concurrent requests cannot refund the same return twice.
  const claim = await db.returnRequest.updateMany({ where: { id, status: r.status }, data: { status: "REFUNDED", resolution: "refund" } });
  if (claim.count !== 1) back(id, "error", "Return changed in the meantime.");
  const out = await issueRefund({ orderId: r.orderId, amountPaise: amount, userId: user.id, reason: `Return ${id.slice(-6)}`, manual: fd.get("manual") === "on" });
  if (!out.ok) {
    await db.returnRequest.updateMany({ where: { id, status: "REFUNDED", refundPaise: null }, data: { status: r.status, resolution: null } });
    back(id, "error", out.error);
  }
  await db.returnRequest.update({ where: { id }, data: { refundPaise: (r.refundPaise ?? 0) + out.amountPaise } });
  await appendTimelineSafe(r.orderId, { by: user.id, type: "return", text: "Return refunded", ref: id });
  await audit(user.id, "return.refund", { type: "ReturnRequest", id }, { amountPaise: out.amountPaise });
  await notify("refunded", r, "", formatMoney(out.amountPaise, r.order.currency));
  back(id, "ok", "Refund issued and the customer was notified.");
}

export async function resolveReturn(fd: FormData): Promise<void> {
  const user = await requirePermission("returns:manage");
  const id = idFrom(fd);
  const resolution = z.enum(RESOLUTIONS).safeParse(fd.get("resolution"));
  if (!resolution.success) back(id, "error", "Choose a resolution.");
  const note = noteFrom(fd);
  const r = await loadReturn(id);
  if (!r) redirect("/admin/returns");
  if (resolution.data === "refund") back(id, "error", "Use the refund form to issue a refund.");
  if (!canMove(r.status, "CLOSED")) back(id, "error", "This return cannot be closed now.");
  if (!(await transition(id, r.status, "CLOSED", note, { resolution: resolution.data }))) back(id, "error", "Return changed in the meantime.");
  await appendTimelineSafe(r.orderId, { by: user.id, type: "return", text: `Return closed (${resolution.data.replace("_", " ")})`, ref: id });
  await audit(user.id, "return.resolve", { type: "ReturnRequest", id }, { resolution: resolution.data });
  back(id, "ok", "Return closed.");
}

export async function closeReturn(fd: FormData): Promise<void> {
  const user = await requirePermission("returns:manage");
  const id = idFrom(fd);
  const r = await loadReturn(id);
  if (!r) redirect("/admin/returns");
  if (!canMove(r.status, "CLOSED")) back(id, "error", "This return cannot be closed now.");
  if (!(await transition(id, r.status, "CLOSED", noteFrom(fd)))) back(id, "error", "Return changed in the meantime.");
  await appendTimelineSafe(r.orderId, { by: user.id, type: "return", text: "Return closed", ref: id });
  await audit(user.id, "return.close", { type: "ReturnRequest", id });
  back(id, "ok", "Return closed.");
}
