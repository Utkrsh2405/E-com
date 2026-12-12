"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit, requirePermission } from "@/lib/guard";
import { loadCourierAdapter } from "./registry-helpers";
import { cancelAndRestock } from "./service";
import { allowedManualTransitions, canCancel, canShip } from "./transitions";
import type { CreateShipmentInput } from "@/lib/couriers/types";
import { emitOrderCancelled, emitOrderPaid, emitShipmentCreated } from "@/lib/events/emitters";
import { onOrderConfirmed } from "@/lib/tracking/order-events";
import { appendTimelineSafe } from "./timeline";
import { issueRefund } from "./refund-core";

const idSchema = z.string().min(1).max(64);

function back(id: string, kind: "ok" | "error", msg: string): never {
  revalidatePath("/admin/orders");
  revalidatePath(`/admin/orders/${id}`);
  redirect(`/admin/orders/${id}?${kind}=${encodeURIComponent(msg)}`);
}

const statusChangeSchema = z.object({ id: idSchema, status: z.enum(["PAID", "FULFILLED"]) });

/**
 * Core status-change logic shared by the redirecting form action (changeOrderStatus) and the
 * non-redirecting inline action (setOrderStatusInline) used by the orders list page.
 */
async function applyStatusChange(id: string, status: "PAID" | "FULFILLED"): Promise<{ ok: true; message: string } | { ok: false; message: string }> {
  const user = await requirePermission("orders:write");
  const order = await db.order.findUnique({ where: { id }, select: { status: true, paymentMethod: true, payments: { where: { status: "CAPTURED" }, select: { id: true }, take: 1 } },
  });
  if (!order) return { ok: false, message: "Order not found." };
  if (!allowedManualTransitions(order.status, order.paymentMethod, order.payments.length > 0).includes(status)) {
    return { ok: false, message: `Cannot change status from ${order.status} to ${status}.` };
  }
  // Guard on the current status so concurrent changes cannot skip the state machine.
  const res = await db.order.updateMany({ where: { id, status: order.status }, data: { status } });
  if (res.count === 0) return { ok: false, message: "Order changed in the meantime. Reload and retry." };
  await audit(user.id, "order.status_change", { type: "Order", id }, { from: order.status, to: status });
  await appendTimelineSafe(id, { by: user.id, type: "status", text: `Status changed from ${order.status} to ${status}` });
  if (status === "PAID") emitOrderPaid(id);
  onOrderConfirmed(id); // idempotent per order; no-op if already sent (e.g. COD at placement)
  return { ok: true, message: `Status set to ${status}.` };
}

export async function changeOrderStatus(formData: FormData): Promise<void> {
  const parsed = statusChangeSchema.safeParse({ id: formData.get("id"), status: formData.get("status") });
  if (!parsed.success) redirect("/admin/orders");
  const { id, status } = parsed.data;
  const result = await applyStatusChange(id, status);
  revalidatePath("/admin/orders");
  revalidatePath(`/admin/orders/${id}`);
  back(id, result.ok ? "ok" : "error", result.message);
}

/**
 * Inline status change for the orders list page: same validation/transition rules as
 * changeOrderStatus, but returns a result instead of redirecting so a client island can show
 * saving/error state without a full page reload.
 */
export async function setOrderStatusInline(id: string, status: "PAID" | "FULFILLED"): Promise<{ ok: boolean; message: string }> {
  const parsed = statusChangeSchema.safeParse({ id, status });
  if (!parsed.success) return { ok: false, message: "Invalid request." };
  const result = await applyStatusChange(parsed.data.id, parsed.data.status);
  if (result.ok) {
    revalidatePath("/admin/orders");
    revalidatePath(`/admin/orders/${parsed.data.id}`);
  }
  return result;
}

export async function cancelOrder(formData: FormData): Promise<void> {
  const user = await requirePermission("orders:write");
  const id = idSchema.safeParse(formData.get("id"));
  if (!id.success) redirect("/admin/orders");

  const order = await db.order.findUnique({
    where: { id: id.data },
    select: { status: true, payments: { select: { status: true } } },
  });
  if (!order) redirect("/admin/orders");
  if (!canCancel(order.status)) back(id.data, "error", `A ${order.status} order cannot be cancelled.`);
  if (order.payments.some((p) => p.status === "CAPTURED" || p.status === "AUTHORIZED")) {
    back(id.data, "error", "This order has a captured payment. Refund it instead of cancelling.");
  }
  const done = await cancelAndRestock(id.data, { allowPaid: true, failPayments: true });
  if (!done) back(id.data, "error", "Order changed in the meantime. Reload and retry.");
  await audit(user.id, "order.cancel", { type: "Order", id: id.data }, { from: order.status, restocked: true });
  await appendTimelineSafe(id.data, { by: user.id, type: "status", text: `Order cancelled (was ${order.status}); stock restored` });
  emitOrderCancelled(id.data, "admin");
  back(id.data, "ok", "Order cancelled and stock restored.");
}

const shipmentSchema = z.object({
  id: idSchema,
  courier: z.string().min(1).max(32),
  weightGrams: z.coerce.number().int().min(1).max(100_000),
  lengthCm: z.coerce.number().int().min(1).max(500).optional(),
  widthCm: z.coerce.number().int().min(1).max(500).optional(),
  heightCm: z.coerce.number().int().min(1).max(500).optional(),
});

const optionalNum = (v: FormDataEntryValue | null) => (v === null || v === "" ? undefined : v);

const addressSchema = z.object({
  name: z.string(),
  phone: z.string(),
  line1: z.string(),
  line2: z.string().nullish(),
  city: z.string(),
  state: z.string(),
  postalCode: z.string(),
  country: z.string().default("IN"),
});

export async function createShipment(formData: FormData): Promise<void> {
  const user = await requirePermission("orders:write");
  const parsed = shipmentSchema.safeParse({
    id: formData.get("id"),
    courier: formData.get("courier"),
    weightGrams: formData.get("weightGrams"),
    lengthCm: optionalNum(formData.get("lengthCm")),
    widthCm: optionalNum(formData.get("widthCm")),
    heightCm: optionalNum(formData.get("heightCm")),
  });
  if (!parsed.success) {
    const id = idSchema.safeParse(formData.get("id"));
    if (!id.success) redirect("/admin/orders");
    back(id.data, "error", "Choose a courier and enter a valid parcel weight.");
  }
  const d = parsed.data;

  const order = await db.order.findUnique({
    where: { id: d.id },
    select: {
      id: true,
      number: true,
      status: true,
      paymentMethod: true,
      totalPaise: true,
      shippingAddress: true,
      items: { select: { sku: true, title: true, quantity: true, pricePaise: true } },
      shipments: { where: { status: { notIn: ["CANCELLED", "FAILED"] } }, select: { id: true }, take: 1 },
    },
  });
  if (!order) redirect("/admin/orders");
  if (order.shipments.length > 0) back(d.id, "error", "This order already has an active shipment.");
  if (!canShip(order.status, order.paymentMethod)) {
    back(d.id, "error", "Only paid orders (or pending COD orders) can be shipped.");
  }
  const addr = addressSchema.safeParse(order.shippingAddress);
  if (!addr.success) back(d.id, "error", "Order has no valid shipping address.");

  const adapter = await loadCourierAdapter(d.courier);
  if (!adapter) back(d.id, "error", "That courier is not active.");

  const input: CreateShipmentInput = {
    orderNumber: order.number,
    orderId: order.id,
    to: { ...addr.data, line2: addr.data.line2 ?? undefined },
    parcel: { weightGrams: d.weightGrams, lengthCm: d.lengthCm, widthCm: d.widthCm, heightCm: d.heightCm },
    items: order.items,
    codAmountPaise: order.paymentMethod === "cod" ? order.totalPaise : undefined,
    declaredValuePaise: order.totalPaise,
  };

  // Claim the order BEFORE calling the courier: lock the Order row, refuse if an active shipment
  // (including an in-flight CREATING placeholder) exists, and insert the placeholder atomically.
  // CREATING has no AWB so the courier webhook (which looks shipments up by awb) never matches it.
  const claimId = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${order.id} FOR UPDATE`;
    const existing = await tx.shipment.count({
      where: { orderId: order.id, status: { notIn: ["CANCELLED", "FAILED"] } },
    });
    if (existing > 0) return null;
    const row = await tx.shipment.create({
      data: { orderId: order.id, courier: d.courier, status: "CREATING" },
      select: { id: true },
    });
    return row.id;
  });
  if (!claimId) back(d.id, "error", "This order already has an active or in-progress shipment.");

  let result: { awb: string; labelUrl?: string };
  try {
    result = await adapter.createShipment(input);
  } catch (e) {
    console.error("createShipment failed", d.courier, e instanceof Error ? e.message : "unknown");
    await db.shipment.updateMany({ where: { id: claimId, status: "CREATING" }, data: { status: "FAILED" } });
    back(d.id, "error", "The courier rejected the shipment request.");
  }

  let shipment: { id: string };
  try {
    shipment = await db.shipment.update({
      where: { id: claimId },
      data: { awb: result.awb, labelUrl: result.labelUrl ?? null, status: "CREATED" },
      select: { id: true },
    });
  } catch {
    // The courier booked the shipment but we could not record it: leave the placeholder CREATING so a
    // duplicate cannot be booked, and surface the AWB for manual reconciliation.
    console.error("shipment finalize failed", d.courier, order.id);
    back(d.id, "error", `Courier booked AWB ${result.awb} but saving failed. Do not retry; reconcile manually.`);
  }
  await audit(user.id, "order.shipment_create", { type: "Order", id: order.id }, {
    shipmentId: shipment.id,
    courier: d.courier,
    awb: result.awb,
  });
  await appendTimelineSafe(order.id, { by: user.id, type: "shipment", text: `Shipment created with ${d.courier} (AWB ${result.awb})` });
  emitShipmentCreated(order.id, shipment.id, d.courier, result.awb);
  back(d.id, "ok", `Shipment created (AWB ${result.awb}).`);
}

/** Full (remaining-balance) refund. Delegates to the shared refund core so partial refunds and returns stay consistent. */
export async function refundOrder(formData: FormData): Promise<void> {
  const user = await requirePermission("orders:refund");
  const id = idSchema.safeParse(formData.get("id"));
  if (!id.success) redirect("/admin/orders");
  const r = await issueRefund({ orderId: id.data, amountPaise: null, userId: user.id, reason: "Full refund" });
  if (!r.ok) back(id.data, "error", r.error);
  back(id.data, "ok", "Refund issued.");
}
