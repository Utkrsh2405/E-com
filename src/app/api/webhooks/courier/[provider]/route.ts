import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCourierAdapter } from "@/lib/couriers/registry";
import { emitShipmentDelivered } from "@/lib/events/emitters";
import { notifyShipmentEvent } from "@/lib/couriers/notify";
import type { NormalizedTrackingEvent } from "@/lib/couriers/types";
import { withApiTiming } from "@/lib/speed/timing";


const RANK: Record<string, number> = {
  CREATED: 0,
  PICKED_UP: 1,
  IN_TRANSIT: 2,
  OUT_FOR_DELIVERY: 3,
  CANCELLED: 4,
  DELIVERED: 5,
  RTO: 5,
};

const TERMINAL = new Set(["DELIVERED", "RTO", "CANCELLED"]);
const MAX_BODY_BYTES = 256 * 1024;

type StoredEvent = { status: string; note?: string; at: string };

export const POST = withApiTiming("POST /api/webhooks/courier/[provider]", async (req: Request, ctx: { params: Promise<{ provider: string }> }) => {
  const { provider } = await ctx.params;
  const adapter = await getCourierAdapter(provider);
  if (!adapter) return NextResponse.json({ error: "unknown provider" }, { status: 404 });

  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > MAX_BODY_BYTES) return NextResponse.json({ error: "payload too large" }, { status: 413 });
  const rawBody = await req.text();
  if (rawBody.length > MAX_BODY_BYTES) return NextResponse.json({ error: "payload too large" }, { status: 413 });
  let event: NormalizedTrackingEvent | null;
  try {
    event = await adapter.verifyWebhook(rawBody, req.headers);
  } catch {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!event) return NextResponse.json({ ok: true, ignored: true });

  const note = event.note?.slice(0, 500);

  const found = await db.shipment.findFirst({ where: { courier: provider, awb: event.awb } });
  if (!found) return NextResponse.json({ ok: true, ignored: true });
  let shipment: typeof found = found;

  let duplicate = false;
  // Optimistic concurrency: the write is guarded on the status we read, so concurrent
  // webhooks cannot silently overwrite each other's tracking history. Retry on conflict.
  for (let attempt = 0; attempt < 4; attempt++) {
    const history = Array.isArray(shipment.trackingEvents) ? (shipment.trackingEvents as StoredEvent[]) : [];
    duplicate = history.some((h) => h.status === event.status);
    if (duplicate) break;
    // Terminal states never change; otherwise never move backwards.
    const stale =
      TERMINAL.has(shipment.status) || (RANK[event.status] ?? 0) < (RANK[shipment.status] ?? 0);
    const entry: StoredEvent = { status: event.status, note, at: new Date().toISOString() };
    const res = await db.shipment.updateMany({
      where: { id: shipment.id, status: shipment.status },
      data: {
        trackingEvents: [...history, entry] as object[],
        ...(stale ? {} : { status: event.status }),
      },
    });
    if (res.count === 1) {
      if (!stale) shipment = { ...shipment, status: event.status };
      break;
    }
    const fresh = await db.shipment.findUnique({ where: { id: shipment.id } });
    if (!fresh) return NextResponse.json({ ok: true, ignored: true });
    shipment = fresh;
  }

  if (event.status === "DELIVERED" && shipment.status === "DELIVERED") {
    // Status-guarded updateMany keeps this idempotent and never resurrects cancelled/refunded orders.
    // COD orders stay PENDING until delivery, so they are fulfilled from PENDING as well.
    await db.order.updateMany({
      where: {
        id: shipment.orderId,
        OR: [{ status: "PAID" }, { status: "PENDING", paymentMethod: "cod" }],
      },
      data: { status: "FULFILLED" },
    });
  }

  if (!duplicate && event.status === "DELIVERED" && shipment.status === "DELIVERED") {
    emitShipmentDelivered(shipment.orderId, shipment.id);
  }

  if (!duplicate) {
    try {
      await notifyShipmentEvent({ orderId: shipment.orderId, shipmentId: shipment.id, courier: provider, event });
    } catch {
      // notification failures must not fail the webhook
    }
  }

  return NextResponse.json({ ok: true });
});
