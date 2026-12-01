import { cookies, headers } from "next/headers";
import { clientIp } from "@/lib/rate-limit";
import { db } from "@/lib/db";
import { recordPurchaseEvent } from "@/lib/analytics/store";
import { dispatchPurchase, type PurchaseContext } from "./purchase";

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
  await Promise.allSettled([recordPurchaseEvent(orderId, order.totalPaise), dispatchPurchase(orderId, ctx)]);
}
