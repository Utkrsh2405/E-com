import { z } from "zod";
import type { NormalizedPaymentEvent, PaymentAdapterFactory } from "../types";
import { hmacSha256, providerJson, requireCred, safeEqual } from "../util";

const BASE = "https://api.stripe.com/v1";
const TOLERANCE_SECONDS = 5 * 60;

const eventSchema = z.object({
  type: z.string(),
  data: z.object({
    object: z.object({
      id: z.string(),
      amount_total: z.number().nullish(),
      payment_status: z.string().optional(),
    }),
  }),
});

function form(entries: Record<string, string | number>) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(entries)) p.append(k, String(v));
  return p.toString();
}

export const stripeFactory: PaymentAdapterFactory = ({ credentials }) => {
  const headers = () => ({
    Authorization: `Bearer ${requireCred(credentials, "secret_key")}`,
    "Content-Type": "application/x-www-form-urlencoded",
  });

  return {
    id: "stripe",
    label: "Card / Wallets (Stripe)",

    async createPayment(input) {
      const sep = input.returnUrl.includes("?") ? "&" : "?";
      const session = await providerJson<{ id: string; url: string }>("stripe", `${BASE}/checkout/sessions`, {
        method: "POST",
        headers: headers(),
        body: form({
          mode: "payment",
          "line_items[0][quantity]": 1,
          "line_items[0][price_data][currency]": input.currency.toLowerCase(),
          "line_items[0][price_data][unit_amount]": input.amountPaise,
          "line_items[0][price_data][product_data][name]": `Order #${input.orderNumber}`,
          customer_email: input.customer.email,
          client_reference_id: input.orderId,
          success_url: `${input.returnUrl}${sep}status=success`,
          cancel_url: `${input.returnUrl}${sep}status=cancelled`,
        }),
      });
      return { providerRef: session.id, action: { type: "redirect", url: session.url } };
    },

    async verifyWebhook(rawBody, h) {
      const secret = requireCred(credentials, "webhook_secret");
      const header = h.get("stripe-signature");
      if (!header) throw new Error("Missing signature");
      let t = "";
      const sigs: string[] = [];
      for (const part of header.split(",")) {
        const i = part.indexOf("=");
        if (i < 0) continue;
        const k = part.slice(0, i).trim();
        const v = part.slice(i + 1).trim();
        if (k === "t") t = v;
        else if (k === "v1") sigs.push(v);
      }
      const ts = Number(t);
      if (!t || !Number.isFinite(ts) || sigs.length === 0) throw new Error("Malformed signature");
      if (Math.abs(Date.now() / 1000 - ts) > TOLERANCE_SECONDS) throw new Error("Timestamp outside tolerance");
      const expected = hmacSha256(secret, `${t}.${rawBody}`, "hex");
      if (!sigs.some((s) => safeEqual(expected, s))) throw new Error("Invalid signature");

      const parsed = eventSchema.safeParse(JSON.parse(rawBody));
      if (!parsed.success) return null;
      const { type, data } = parsed.data;
      const obj = data.object;
      let status: NormalizedPaymentEvent["status"];
      switch (type) {
        case "checkout.session.completed":
          if (obj.payment_status !== "paid") return null; // async method still pending
          status = "CAPTURED";
          break;
        case "checkout.session.async_payment_succeeded":
          status = "CAPTURED";
          break;
        case "checkout.session.async_payment_failed":
        case "checkout.session.expired":
          status = "FAILED";
          break;
        default:
          return null;
      }
      return { providerRef: obj.id, status, amountPaise: obj.amount_total ?? undefined, raw: parsed.data };
    },

    async refund(providerRef, amountPaise) {
      const s = await providerJson<{ payment_intent: string | null }>(
        "stripe",
        `${BASE}/checkout/sessions/${encodeURIComponent(providerRef)}`,
        { headers: headers() },
      );
      if (!s.payment_intent) throw new Error("Session has no payment to refund");
      const r = await providerJson<{ id: string }>("stripe", `${BASE}/refunds`, {
        method: "POST",
        headers: headers(),
        body: form({ payment_intent: s.payment_intent, amount: amountPaise }),
      });
      return { refundRef: r.id };
    },

    async getStatus(providerRef) {
      const s = await providerJson<{ payment_status: string; status: string }>(
        "stripe",
        `${BASE}/checkout/sessions/${encodeURIComponent(providerRef)}`,
        { headers: headers() },
      );
      if (s.payment_status === "paid") return "CAPTURED";
      if (s.status === "expired") return "FAILED";
      return "PENDING";
    },
  };
};
