import { db } from "@/lib/db";
import { emit } from "./bus";

// Fire-and-forget helpers that load the minimal payload from the DB and emit. Never throw, never awaited by callers.
// Call AFTER the DB change has committed.

function safe(fn: () => Promise<void>): void {
  void fn().catch((e) => console.error("[events] emit helper failed:", e instanceof Error ? e.message : "unknown"));
}

export function emitOrderCreated(orderId: string): void {
  safe(async () => {
    const o = await db.order.findUnique({ where: { id: orderId }, select: { id: true, number: true, totalPaise: true, status: true } });
    if (o) emit("order.created", { orderId: o.id, orderNumber: String(o.number), totalPaise: o.totalPaise, currency: "INR", status: o.status });
  });
}

export function emitOrderPaid(orderId: string): void {
  safe(async () => {
    const o = await db.order.findUnique({ where: { id: orderId }, select: { id: true, number: true, totalPaise: true, paymentMethod: true } });
    if (o) emit("order.paid", { orderId: o.id, orderNumber: String(o.number), totalPaise: o.totalPaise, paymentMethod: o.paymentMethod ?? undefined });
  });
}

export function emitOrderCancelled(orderId: string, reason?: string): void {
  safe(async () => {
    const o = await db.order.findUnique({ where: { id: orderId }, select: { id: true, number: true } });
    if (o) emit("order.cancelled", { orderId: o.id, orderNumber: String(o.number), reason });
  });
}

export function emitOrderRefunded(orderId: string, refundPaise: number): void {
  safe(async () => {
    const o = await db.order.findUnique({ where: { id: orderId }, select: { id: true, number: true } });
    if (o) emit("order.refunded", { orderId: o.id, orderNumber: String(o.number), refundPaise });
  });
}

export function emitShipmentCreated(orderId: string, shipmentId: string, courier?: string, trackingNumber?: string): void {
  safe(async () => emit("shipment.created", { orderId, shipmentId, courier, trackingNumber }));
}

export function emitShipmentDelivered(orderId: string, shipmentId: string): void {
  safe(async () => emit("shipment.delivered", { orderId, shipmentId }));
}
