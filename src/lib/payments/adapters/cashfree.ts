import { z } from "zod";
import type { NormalizedPaymentEvent, PaymentAdapterFactory } from "../types";
import { hmacSha256, providerJson, requireCred, safeEqual } from "../util";

const API_VERSION = "2023-08-01";

const eventSchema = z.object({
  type: z.string(),
  data: z
    .object({
      order: z.object({ order_id: z.string() }).optional(),
      payment: z.object({ payment_amount: z.number().optional() }).optional(),
      refund: z.object({ refund_status: z.string().optional(), refund_amount: z.number().optional() }).optional(),
    }),
});

const toPaise = (rupees: number) => Math.round(rupees * 100);

export const cashfreeFactory: PaymentAdapterFactory = ({ credentials, settings }) => {
  const isProd = (settings.mode === "live" || settings.environment === "production");
  const base = isProd ? "https://api.cashfree.com/pg" : "https://sandbox.cashfree.com/pg";
  const headers = () => ({
    "x-client-id": requireCred(credentials, "app_id"),
    "x-client-secret": requireCred(credentials, "secret_key"),
    "x-api-version": API_VERSION,
    "Content-Type": "application/json",
  });

  return {
    id: "cashfree",
    label: "Cashfree (UPI, Cards, Netbanking)",

    async createPayment(input) {
      const cfOrderId = `ord_${input.orderId}`;
      const sep = input.returnUrl.includes("?") ? "&" : "?";
      const o = await providerJson<{ order_id: string; payment_session_id: string }>("cashfree", `${base}/orders`, {
        method: "POST",
        headers: headers(),
        body: JSON.stringify({
          order_id: cfOrderId,
          order_amount: input.amountPaise / 100,
          order_currency: input.currency,
          customer_details: {
            customer_id: `c_${input.orderId}`,
            customer_email: input.customer.email,
            customer_phone: input.customer.phone ?? "9999999999",
            customer_name: input.customer.name,
          },
          order_meta: { return_url: `${input.returnUrl}${sep}cf_order_id={order_id}` },
        }),
      });
      return {
        providerRef: o.order_id,
        action: {
          type: "sdk",
          params: { paymentSessionId: o.payment_session_id, mode: isProd ? "production" : "sandbox" },
        },
      };
    },

    async verifyWebhook(rawBody, h) {
      // Cashfree signs webhooks with the client secret unless a dedicated webhook_secret is configured.
      const secret = credentials.webhook_secret || requireCred(credentials, "secret_key");
      const ts = h.get("x-webhook-timestamp");
      const sig = h.get("x-webhook-signature");
      if (!ts || !sig || !safeEqual(hmacSha256(secret, ts + rawBody, "base64"), sig)) throw new Error("Invalid signature");

      const parsed = eventSchema.safeParse(JSON.parse(rawBody));
      if (!parsed.success) return null;
      const { type, data } = parsed.data;
      const orderId = data.order?.order_id;
      if (!orderId) return null;

      let status: NormalizedPaymentEvent["status"];
      let amountPaise: number | undefined;
      switch (type) {
        case "PAYMENT_SUCCESS_WEBHOOK":
          status = "CAPTURED";
          amountPaise = data.payment?.payment_amount != null ? toPaise(data.payment.payment_amount) : undefined;
          break;
        // PAYMENT_FAILED / USER_DROPPED are intentionally ignored: the customer may retry on the same
        // Cashfree order, so one failed attempt must not cancel the order / restock.
        case "REFUND_STATUS_WEBHOOK":
          if (data.refund?.refund_status !== "SUCCESS") return null;
          status = "REFUNDED";
          amountPaise = data.refund.refund_amount != null ? toPaise(data.refund.refund_amount) : undefined;
          break;
        default:
          return null;
      }
      return { providerRef: orderId, status, amountPaise, raw: parsed.data };
    },

    async refund(providerRef, amountPaise) {
      const refundId = `rf_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const r = await providerJson<{ refund_id?: string }>(
        "cashfree",
        `${base}/orders/${encodeURIComponent(providerRef)}/refunds`,
        {
          method: "POST",
          headers: headers(),
          body: JSON.stringify({ refund_id: refundId, refund_amount: amountPaise / 100 }),
        },
      );
      return { refundRef: r.refund_id ?? refundId };
    },

    async getStatus(providerRef) {
      const o = await providerJson<{ order_status: string }>("cashfree", `${base}/orders/${encodeURIComponent(providerRef)}`, {
        headers: headers(),
      });
      if (o.order_status === "PAID") return "CAPTURED";
      if (o.order_status === "EXPIRED" || o.order_status === "TERMINATED") return "FAILED";
      return "PENDING";
    },
  };
};
