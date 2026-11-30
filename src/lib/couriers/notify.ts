import type { NormalizedTrackingEvent } from "./types";

/**
 * Customer-notification hook point, called by the courier webhook after a shipment
 * status actually changes. Intentionally a no-op.
 * TODO: wire to the app's event/notification system (email/SMS/WhatsApp) once it exists,
 * e.g. "shipment.out_for_delivery" and "shipment.delivered" templates.
 */
export async function notifyShipmentEvent(ctx: {
  orderId: string;
  shipmentId: string;
  courier: string;
  event: NormalizedTrackingEvent;
}): Promise<void> {
  void ctx;
}
