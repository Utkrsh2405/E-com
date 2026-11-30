import { db } from "@/lib/db";
import { listActiveIntegrations } from "@/lib/integrations/store";
import { claimOnce, releaseClaim } from "./dedupe";
import { sendGa4Event, sendMetaEvent } from "./capi";
import { hashEmail, hashPhone, hashNormalized } from "./hash";

/** Optional browser context captured at checkout/payment time (none of it is required). */
export type PurchaseContext = {
  ip?: string;
  userAgent?: string;
  fbp?: string;
  fbc?: string;
  /** GA client id (from the _ga cookie, e.g. "1234.5678"). */
  gaClientId?: string;
  sourceUrl?: string;
  /** Pass false when the buyer declined marketing consent / sent DNT: server events are then skipped. */
  marketingConsent?: boolean;
  /** Count a still-PENDING order (cash-on-delivery conversions at placement). Idempotent with the later PAID call. */
  allowPending?: boolean;
};

export const purchaseEventId = (orderId: string) => `purchase_${orderId}`;

const COOKIE_SAFE = /^[A-Za-z0-9._-]{1,200}$/;
const defined = (x: string | undefined): x is string => !!x;

function siteUrl(): string | undefined {
  return process.env.NEXT_PUBLIC_SITE_URL || process.env.SITE_URL || undefined;
}

function logResult(provider: string, orderId: string, r: { ok: boolean; status?: number; error?: string }): boolean {
  if (!r.ok) console.error(`[tracking] ${provider} purchase failed`, orderId, r.status ?? r.error);
  return r.ok;
}

/**
 * Sends the Purchase event to every active ADS integration. Idempotent per order, never throws.
 * Call after payment is confirmed (e.g. from the payment webhook / order PAID transition).
 */
export async function dispatchPurchase(orderId: string, ctx: PurchaseContext = {}): Promise<void> {
  const claimKey = `trk:purchase:${orderId}`;
  let claimed = false;
  if (ctx.marketingConsent !== true) return;
  try {
    if (!(await claimOnce(claimKey, 60 * 60 * 24 * 7))) return;
    claimed = true;

    const [order, integrations] = await Promise.all([
      db.order.findUnique({
        where: { id: orderId },
        include: { customer: { select: { email: true, phone: true } }, items: true },
      }),
      listActiveIntegrations("ADS"),
    ]);
    if (!order || (order.status !== "PAID" && order.status !== "FULFILLED" && !(ctx.allowPending && order.status === "PENDING")) || !integrations.length) {
      await releaseClaim(claimKey);
      return;
    }

    const eventId = purchaseEventId(order.id);
    const value = order.totalPaise / 100;
    const currency = order.currency;
    const addr = (order.shippingAddress as Record<string, string | null> | null) ?? {};
    const phone = order.customer?.phone ?? addr.phone ?? undefined;
    const base = siteUrl();
    const sourceUrl = ctx.sourceUrl ?? (base ? `${base.replace(/\/$/, "")}/checkout` : undefined);

    const tasks: Promise<boolean>[] = [];

    for (const it of integrations) {
      if (it.provider === "meta") {
        const pixelId = String(it.settings.pixel_id ?? "");
        const accessToken = it.credentials.capi_access_token;
        if (!pixelId || !accessToken) continue;
        const testEventCode = it.settings.test_event_code ? String(it.settings.test_event_code) : undefined;
        tasks.push(
          sendMetaEvent(
            { pixelId, accessToken, testEventCode },
            {
              event_name: "Purchase",
              event_id: eventId,
              event_source_url: sourceUrl,
              user_data: {
                em: [hashEmail(order.customer?.email)].filter(defined),
                ph: [hashPhone(phone)].filter(defined),
                country: [hashNormalized(/^[A-Za-z]{2}$/.test(addr.country ?? "") ? addr.country : "IN")].filter(defined),
                client_ip_address: ctx.ip,
                client_user_agent: ctx.userAgent,
                fbp: ctx.fbp && COOKIE_SAFE.test(ctx.fbp) ? ctx.fbp : undefined,
                fbc: ctx.fbc && COOKIE_SAFE.test(ctx.fbc) ? ctx.fbc : undefined,
              },
              custom_data: {
                currency,
                value,
                order_id: order.id,
                num_items: order.items.reduce((n, i) => n + i.quantity, 0),
                content_type: "product",
                content_ids: order.items.map((i) => i.sku),
                contents: order.items.map((i) => ({ id: i.sku, quantity: i.quantity, item_price: i.pricePaise / 100 })),
              },
            },
          ).then((r) => logResult("meta", orderId, r)),
        );
      } else if (it.provider === "ga4") {
        const measurementId = String(it.settings.measurement_id ?? "");
        const apiSecret = it.credentials.api_secret;
        if (!measurementId || !apiSecret) continue;
        const clientId = ctx.gaClientId && COOKIE_SAFE.test(ctx.gaClientId) ? ctx.gaClientId : `server.${order.id}`;
        tasks.push(
          sendGa4Event({ measurementId, apiSecret }, clientId, [
            {
              name: "purchase",
              params: {
                transaction_id: order.id,
                event_id: eventId,
                value,
                currency,
                shipping: order.shippingPaise / 100,
                tax: order.taxPaise / 100,
                items: order.items.map((i) => ({
                  item_id: i.sku,
                  item_name: i.title,
                  quantity: i.quantity,
                  price: i.pricePaise / 100,
                })),
              },
            },
          ]).then((r) => logResult("ga4", orderId, r)),
        );
      }
      // google_ads: conversions are recorded client-side via gtag (no server API without OAuth).
    }

    if (!tasks.length) {
      await releaseClaim(claimKey);
      return;
    }
    const results = await Promise.all(tasks);
    // If everything failed, free the claim so a retry can resend.
    if (!results.some(Boolean)) await releaseClaim(claimKey);
  } catch (e) {
    console.error("[tracking] dispatchPurchase failed", orderId, e instanceof Error ? e.name : "error");
    if (claimed) await releaseClaim(claimKey).catch(() => {});
  }
}
