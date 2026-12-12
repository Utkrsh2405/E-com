import { cookies, headers } from "next/headers";
import { clientIp } from "@/lib/rate-limit";
import { db } from "@/lib/db";
import { recordPurchaseEvent } from "@/lib/analytics/store";
import { dispatchPurchase, type PurchaseContext } from "./purchase";
import { claimOnce } from "./dedupe";
import { sendMail } from "@/lib/mail";
import { orderConfirmationEmail } from "@/lib/mail/templates";
import { formatMoney } from "@/lib/markets/pricing";

/**
 * Fire-and-forget purchase side effects. Call AFTER the DB transaction commits. Never throws, never awaited by callers.
 * Pass { fromBuyerRequest: true } only inside the buyer's own request (server action) so their cookies/IP can be used.
 */
export function onOrderConfirmed(orderId: string, opts: { fromBuyerRequest?: boolean; allowPending?: boolean } = {}): void {
  void run(orderId, opts).catch(() => {});
}

async function run(orderId: string, opts: { fromBuyerRequest?: boolean; allowPending?: boolean }): Promise<void> {
  const ctx: PurchaseContext = { allowPending: opts.allowPending };
  if (opts.fromBuyerRequest) {
    try {
      const jar = await cookies();
      const h = await headers();
      ctx.marketingConsent = jar.get("consent_marketing")?.value === "1" && h.get("dnt") !== "1" && h.get("sec-gpc") !== "1";
      ctx.fbp = jar.get("_fbp")?.value;
      ctx.fbc = jar.get("_fbc")?.value;
      const ga = jar.get("_ga")?.value?.split(".").slice(2).join(".");
      if (ga) ctx.gaClientId = ga;
      ctx.userAgent = h.get("user-agent") ?? undefined;
      {
        const ip = clientIp(h);
        ctx.ip = ip === "unknown" ? undefined : ip;
      }
    } catch {
      /* no request context */
    }
  }
  const order = await db.order.findUnique({ where: { id: orderId }, select: { totalPaise: true, utm: true } });
  if (!order) return;
  if (ctx.marketingConsent === undefined) {
    // Webhook/admin/draft paths: use the consent persisted at placement; absent => no consent (fail closed).
    const u = order.utm as Record<string, unknown> | null;
    ctx.marketingConsent = u?._mc === "1";
  }
  await Promise.allSettled([recordPurchaseEvent(orderId, order.totalPaise), dispatchPurchase(orderId, ctx), sendOrderConfirmationEmail(orderId)]);
}

/** Sends the order-confirmation email once per order (claimed via the shared dedupe store), never throws. */
async function sendOrderConfirmationEmail(orderId: string): Promise<void> {
  try {
    if (!(await claimOnce(`mail:order-confirmation:${orderId}`, 60 * 60 * 24 * 30))) return;
    const full = await db.order.findUnique({
      where: { id: orderId },
      select: {
        number: true,
        totalPaise: true,
        currency: true,
        shippingRateName: true,
        customer: { select: { email: true } },
        items: { select: { title: true, quantity: true, pricePaise: true } },
      },
    });
    const email = full?.customer?.email;
    if (!full || !email) return;
    const msg = orderConfirmationEmail({
      number: String(full.number),
      totalLabel: formatMoney(full.totalPaise, full.currency),
      shippingMethod: full.shippingRateName ?? undefined,
      items: full.items.map((it) => ({
        title: it.title,
        quantity: it.quantity,
        priceLabel: formatMoney(it.pricePaise * it.quantity, full.currency),
      })),
    });
    await sendMail({ to: email, ...msg });
  } catch {
    /* best-effort: never block order side effects on mail delivery */
  }
}
