import { z } from "zod";
import type { NormalizedPaymentEvent, PaymentAdapterFactory } from "../types";
import { hmacSha256, providerJson, requireCred, safeEqual } from "../util";

const BASE = "https://api.razorpay.com/v1";

const eventSchema = z.object({
  event: z.string(),
  payload: z
    .object({
      payment: z.object({ entity: z.object({ order_id: z.string().nullish(), amount: z.number().optional() }) }).optional(),
      order: z.object({ entity: z.object({ id: z.string(), amount_paid: z.number().optional() }) }).optional(),
      refund: z.object({ entity: z.object({ amount: z.number().optional() }) }).optional(),
    }),
});

export const razorpayFactory: PaymentAdapterFactory = ({ credentials }) => {
  const auth = () =>
    "Basic " + Buffer.from(`${requireCred(credentials, "key_id")}:${requireCred(credentials, "key_secret")}`).toString("base64");
  const headers = () => ({ Authorization: auth(), "Content-Type": "application/json" });

  return {
    id: "razorpay",
    label: "Razorpay (UPI, Cards, Netbanking)",

    async createPayment(input) {
      const order = await providerJson<{ id: string }>("razorpay", `${BASE}/orders`, {
        method: "POST",
        headers: headers(),
        body: JSON.stringify({
          amount: input.amountPaise,
          currency: input.currency,
          receipt: `order_${input.orderNumber}`,
          notes: { orderId: input.orderId },
        }),
      });
      return {
        providerRef: order.id,
        action: {
          type: "sdk",
          params: {
            // key_id is the public publishable key; key_secret is never returned.
            key: requireCred(credentials, "key_id"),
            orderId: order.id,
            amount: input.amountPaise,
            currency: input.currency,
            // Customer details are passed as `prefill` by the checkout window. Razorpay's top-level `name` is the
            // MERCHANT's name (shown in the pay window); leaving it out shows your Razorpay business name.
          },
        },
      };
    },

    async verifyWebhook(rawBody, h) {
      const secret = requireCred(credentials, "webhook_secret");
      const sig = h.get("x-razorpay-signature");
      if (!sig || !safeEqual(hmacSha256(secret, rawBody, "hex"), sig)) throw new Error("Invalid signature");

      const parsed = eventSchema.safeParse(JSON.parse(rawBody));
      if (!parsed.success) return null;
      const { event, payload } = parsed.data;
      const orderId = payload.payment?.entity.order_id ?? payload.order?.entity.id;
      if (!orderId) return null;

      let status: NormalizedPaymentEvent["status"];
      let amountPaise = payload.payment?.entity.amount;
      switch (event) {
        case "payment.captured":
        case "order.paid":
          status = "CAPTURED";
          if (event === "order.paid") amountPaise = payload.order?.entity.amount_paid ?? amountPaise;
          break;
        // payment.failed is intentionally ignored: the customer can retry on the same Razorpay order,
        // so one failed attempt must not cancel the order / restock (a later capture would oversell).
        case "refund.processed":
          status = "REFUNDED";
          amountPaise = payload.refund?.entity.amount ?? amountPaise;
          break;
        default:
          return null;
      }
      return { providerRef: orderId, status, amountPaise, raw: parsed.data };
    },

    async refund(providerRef, amountPaise) {
      // Refunds are per payment; find the captured payment for this order.
      const pays = await providerJson<{ items: { id: string; status: string }[] }>(
        "razorpay",
        `${BASE}/orders/${encodeURIComponent(providerRef)}/payments`,
        { headers: headers() },
      );
      const captured = pays.items.find((p) => p.status === "captured");
      if (!captured) throw new Error("No captured payment to refund");
      const r = await providerJson<{ id: string }>("razorpay", `${BASE}/payments/${captured.id}/refund`, {
        method: "POST",
        headers: headers(),
        body: JSON.stringify({ amount: amountPaise }),
      });
      return { refundRef: r.id };
    },

    async getStatus(providerRef) {
      const o = await providerJson<{ status: string }>("razorpay", `${BASE}/orders/${encodeURIComponent(providerRef)}`, {
        headers: headers(),
      });
      return o.status === "paid" ? "CAPTURED" : "PENDING";
    },
  };
};
