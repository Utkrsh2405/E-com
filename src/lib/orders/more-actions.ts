"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { audit, requirePermission } from "@/lib/guard";
import { limitBy } from "@/lib/rate-limit";
import { sendMail } from "@/lib/mail";
import { getSetting, setSetting } from "@/lib/settings/store";
import { issueRefund } from "./refund-core";
import { appendTimeline, appendTimelineSafe } from "./timeline";
import { normalizeTags } from "./tags";
import { orderSummaryEmail } from "./emails";
import { parseMajor } from "@/lib/markets/pricing";
import { getStoreProfile } from "./store-profile";
import { parseViews, type OrderView } from "./views";

const idSchema = z.string().min(1).max(64);

function back(id: string, kind: "ok" | "error", msg: string): never {
  revalidatePath("/admin/orders");
  revalidatePath(`/admin/orders/${id}`);
  redirect(`/admin/orders/${id}?${kind}=${encodeURIComponent(msg)}`);
}

function backList(kind: "ok" | "error", msg: string, query = ""): never {
  revalidatePath("/admin/orders");
  const p = new URLSearchParams(query);
  p.set(kind, msg);
  redirect(`/admin/orders?${p.toString()}`);
}

const orderIdFrom = (fd: FormData) => {
  const id = idSchema.safeParse(fd.get("id"));
  if (!id.success) redirect("/admin/orders");
  return id.data;
};

export async function saveOrderNotes(fd: FormData): Promise<void> {
  const user = await requirePermission("orders:write");
  const id = orderIdFrom(fd);
  const notes = z.string().max(2000).safeParse(String(fd.get("notes") ?? ""));
  if (!notes.success) back(id, "error", "Notes are limited to 2000 characters.");
  const res = await db.order.updateMany({ where: { id }, data: { notes: notes.data.trim() || null } });
  if (res.count === 0) redirect("/admin/orders");
  await audit(user.id, "order.notes_update", { type: "Order", id });
  back(id, "ok", "Internal notes saved.");
}

export async function addTimelineNote(fd: FormData): Promise<void> {
  const user = await requirePermission("orders:write");
  const id = orderIdFrom(fd);
  const text = z.string().trim().min(1).max(500).safeParse(String(fd.get("text") ?? ""));
  if (!text.success) back(id, "error", "Write a comment (max 500 characters).");
  const exists = await db.order.count({ where: { id } });
  if (!exists) redirect("/admin/orders");
  await appendTimeline(id, { by: user.id, type: "note", text: text.data });
  await audit(user.id, "order.comment", { type: "Order", id });
  back(id, "ok", "Comment added to the timeline.");
}

export async function setOrderTags(fd: FormData): Promise<void> {
  const user = await requirePermission("orders:write");
  const id = orderIdFrom(fd);
  const tags = normalizeTags(String(fd.get("tags") ?? ""));
  const res = await db.order.updateMany({ where: { id }, data: { tags } });
  if (res.count === 0) redirect("/admin/orders");
  await audit(user.id, "order.tags_update", { type: "Order", id }, { count: tags.length });
  back(id, "ok", "Tags updated.");
}

const bulkSchema = z.object({
  ids: z.array(idSchema).min(1).max(200),
  op: z.enum(["add_tag", "remove_tag", "add_note"]),
  value: z.string().trim().min(1).max(500),
});

export async function bulkOrderAction(fd: FormData): Promise<void> {
  const user = await requirePermission("orders:write");
  const returnQuery = String(fd.get("returnQuery") ?? "").slice(0, 500);
  const parsed = bulkSchema.safeParse({ ids: fd.getAll("ids").map(String), op: fd.get("op"), value: fd.get("value") });
  if (!parsed.success) backList("error", "Select orders and enter a value for the bulk action.", returnQuery);
  const { ids, op, value } = parsed.data;
  if (!(await limitBy("order-bulk", user.id, 30, 60))) backList("error", "Too many bulk actions; wait a minute.", returnQuery);

  if (op === "add_note") {
    for (const id of ids) await appendTimelineSafe(id, { by: user.id, type: "note", text: value });
  } else {
    const tags = normalizeTags(value);
    if (tags.length === 0) backList("error", "Enter a valid tag.", returnQuery);
    await db.$transaction(async (tx) => {
      const rows = await tx.order.findMany({ where: { id: { in: ids } }, select: { id: true, tags: true } });
      for (const r of rows) {
        const next = op === "add_tag" ? normalizeTags([...r.tags, ...tags]) : r.tags.filter((t) => !tags.includes(t));
        await tx.order.update({ where: { id: r.id }, data: { tags: next } });
      }
    });
  }
  await audit(user.id, `order.bulk_${op}`, undefined, { count: ids.length });
  backList("ok", `Updated ${ids.length} order${ids.length === 1 ? "" : "s"}.`, returnQuery);
}

const addressSchema = z.object({
  name: z.string().trim().min(1).max(120),
  phone: z.string().trim().max(30),
  line1: z.string().trim().min(1).max(200),
  line2: z.string().trim().max(200).optional(),
  city: z.string().trim().min(1).max(100),
  state: z.string().trim().min(1).max(100),
  postalCode: z.string().trim().min(2).max(12).regex(/^[A-Za-z0-9 -]+$/),
  country: z.string().trim().length(2).transform((s) => s.toUpperCase()),
});

export async function editShippingAddress(fd: FormData): Promise<void> {
  const user = await requirePermission("orders:write");
  const id = orderIdFrom(fd);
  const parsed = addressSchema.safeParse(Object.fromEntries([...fd.entries()].filter(([, v]) => typeof v === "string")));
  if (!parsed.success) back(id, "error", `Check the address: ${parsed.error.issues[0]?.path.join(".") ?? "field"} is invalid.`);
  const o = await db.order.findUnique({
    where: { id },
    select: { status: true, shippingAddress: true, shipments: { where: { status: { notIn: ["CANCELLED", "FAILED"] } }, select: { id: true }, take: 1 } },
  });
  if (!o) redirect("/admin/orders");
  if (!["DRAFT", "PENDING", "PAID"].includes(o.status) || o.shipments.length > 0) {
    back(id, "error", "The address can only be edited before the order ships.");
  }
  const before = (o.shippingAddress ?? {}) as Record<string, unknown>;
  const after = { ...parsed.data, line2: parsed.data.line2 || null };
  const changed = Object.keys(after).filter((k) => (before[k] ?? null) !== (after as Record<string, unknown>)[k]);
  await db.order.update({ where: { id }, data: { shippingAddress: after as Prisma.InputJsonValue } });
  await appendTimeline(id, { by: user.id, type: "edit", text: `Shipping address edited (${changed.join(", ") || "no changes"})` });
  await audit(user.id, "order.address_edit", { type: "Order", id }, { fields: changed });
  back(id, "ok", "Shipping address updated.");
}

export async function resendConfirmation(fd: FormData): Promise<void> {
  const user = await requirePermission("orders:write");
  const id = orderIdFrom(fd);
  if (!(await limitBy("order-resend", `${user.id}:${id}`, 5, 600))) back(id, "error", "Too many resends; try again in a few minutes.");
  const o = await db.order.findUnique({
    where: { id },
    select: {
      number: true, currency: true, subtotalPaise: true, discountPaise: true, shippingPaise: true, taxPaise: true, giftCardPaise: true, totalPaise: true, status: true,
      customer: { select: { email: true } },
      items: { select: { title: true, sku: true, quantity: true, pricePaise: true } },
    },
  });
  if (!o) redirect("/admin/orders");
  if (!o.customer?.email) back(id, "error", "This order has no customer email.");
  if (o.status === "DRAFT") back(id, "error", "Drafts use 'Send invoice' from the draft orders area.");
  const store = await getStoreProfile();
  const mail = orderSummaryEmail(o, { kind: "confirmation", storeName: store.name });
  const r = await sendMail({ to: o.customer.email, ...mail });
  if (!r.ok) back(id, "error", "The email could not be sent. Check your email integration.");
  await appendTimeline(id, { by: user.id, type: "email", text: "Order confirmation email resent" });
  await audit(user.id, "order.resend_confirmation", { type: "Order", id });
  back(id, "ok", "Confirmation email sent.");
}

const refundSchema = z.object({
  id: idSchema,
  amount: z.string().trim().max(14).optional(),
  reason: z.string().trim().max(200).optional(),
  manual: z.string().optional(),
});

/** Refund dialog: blank amount = refund the remaining balance. Amount is in MAJOR units of the order currency. */
export async function refundOrderAmount(fd: FormData): Promise<void> {
  const user = await requirePermission("orders:refund");
  const parsed = refundSchema.safeParse({ id: fd.get("id"), amount: fd.get("amount") ?? undefined, reason: fd.get("reason") ?? undefined, manual: fd.get("manual") ?? undefined });
  if (!parsed.success) redirect("/admin/orders");
  const { id } = parsed.data;
  if (!(await limitBy("order-refund", user.id, 20, 60))) back(id, "error", "Too many refund attempts; wait a minute.");
  const order = await db.order.findUnique({ where: { id }, select: { currency: true } });
  if (!order) redirect("/admin/orders");
  let minor: number | null = null;
  if (parsed.data.amount) {
    minor = parseMajor(parsed.data.amount, order.currency);
    if (minor === null) back(id, "error", "Enter a valid refund amount.");
  }
  const r = await issueRefund({ orderId: id, amountPaise: minor, userId: user.id, reason: parsed.data.reason ?? "", manual: parsed.data.manual === "on" });
  if (!r.ok) back(id, "error", r.error);
  back(id, "ok", r.full ? "Order fully refunded." : "Partial refund issued.");
}

export async function saveOrderView(fd: FormData): Promise<void> {
  const user = await requirePermission("orders:read");
  const name = z.string().trim().min(1).max(40).safeParse(fd.get("name"));
  const query = z.string().max(500).safeParse(String(fd.get("query") ?? ""));
  if (!name.success || !query.success) backList("error", "Give the view a name (max 40 characters).");
  const key = `order-views:${user.id}`;
  const views = await getSetting<OrderView[]>(key, parseViews, []);
  const clean = new URLSearchParams(query.data);
  for (const k of ["page", "ok", "error"]) clean.delete(k);
  const next = [...views.filter((v) => v.name !== name.data), { name: name.data, query: clean.toString() }].slice(-20);
  await setSetting(key, next);
  backList("ok", "View saved.", clean.toString());
}

export async function deleteOrderView(fd: FormData): Promise<void> {
  const user = await requirePermission("orders:read");
  const name = String(fd.get("name") ?? "").slice(0, 40);
  const key = `order-views:${user.id}`;
  const views = await getSetting<OrderView[]>(key, parseViews, []);
  await setSetting(key, views.filter((v) => v.name !== name));
  backList("ok", "View removed.");
}
