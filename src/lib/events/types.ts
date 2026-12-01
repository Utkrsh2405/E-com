// Event catalogue. Payloads are deliberately minimal (ids, totals in paise, status): no names, emails, phones or addresses.

export const EVENT_NAMES = [
  "order.created",
  "order.paid",
  "order.cancelled",
  "order.refunded",
  "shipment.created",
  "shipment.delivered",
  "product.updated",
  "customer.created",
] as const;

export type EventName = (typeof EVENT_NAMES)[number];

export type EventPayloads = {
  "order.created": { orderId: string; orderNumber?: string; totalPaise: number; currency?: string; status: string };
  "order.paid": { orderId: string; orderNumber?: string; totalPaise: number; paymentMethod?: string };
  "order.cancelled": { orderId: string; orderNumber?: string; reason?: string };
  "order.refunded": { orderId: string; orderNumber?: string; refundPaise: number };
  "shipment.created": { orderId: string; shipmentId: string; courier?: string; trackingNumber?: string };
  "shipment.delivered": { orderId: string; shipmentId: string };
  "product.updated": { productId: string; slug?: string; status?: string };
  "customer.created": { customerId: string };
};

export type EventHandler<E extends EventName = EventName> = (event: E, payload: EventPayloads[E]) => void | Promise<void>;
