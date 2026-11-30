import { db } from "@/lib/db";
import { audit } from "@/lib/guard";
import { loadPaymentAdapter } from "./registry-helpers";
import { cancelAndRestock } from "./service";
import { canExpire, expiryCutoff, type ProviderCheck } from "./expire-helpers";

export type ExpireResult = { scanned: number; expired: number; skipped: number };

/**
 * Cancels abandoned PENDING online orders (and returns their stock). Orders with a captured/authorized
 * payment are never selected; where an INITIATED transaction exists the provider is re-checked and the
 * order is left alone if money was captured (the webhook settles it) or the check fails.
 */
export async function expirePendingOrders(
  opts: { olderThanMinutes?: number; limit?: number } = {},
): Promise<ExpireResult> {
  const olderThanMinutes = opts.olderThanMinutes ?? 60;
  const limit = Math.min(Math.max(Math.floor(opts.limit ?? 100), 1), 500);
  const cutoff = expiryCutoff(new Date(), olderThanMinutes);

  const orders = await db.order.findMany({
    where: {
      status: "PENDING",
      createdAt: { lt: cutoff },
      paymentMethod: { notIn: ["cod", "invoice"] },
      payments: { none: { status: { in: ["CAPTURED", "AUTHORIZED"] } } },
    },
    orderBy: { updatedAt: "asc" },
    take: limit,
    select: {
      id: true,
      payments: { where: { status: "INITIATED" }, select: { provider: true, providerRef: true } },
    },
  });

  let expired = 0;
  let skipped = 0;
  for (const o of orders) {
    const checks: ProviderCheck[] = [];
    for (const p of o.payments) {
      if (!p.providerRef) continue;
      const adapter = await loadPaymentAdapter(p.provider);
      if (!adapter) {
        checks.push("ERROR");
        continue;
      }
      try {
        checks.push(await adapter.getStatus(p.providerRef));
      } catch {
        checks.push("ERROR");
      }
    }
    if (!canExpire(checks)) {
      skipped++;
      // Push skipped rows to the back of the queue so they cannot starve newer abandoned orders.
      await db.order.updateMany({ where: { id: o.id, status: "PENDING" }, data: { updatedAt: new Date() } }).catch(() => {});
      continue;
    }
    try {
      const done = await cancelAndRestock(o.id, { failPayments: true });
      if (!done) {
        skipped++;
        continue;
      }
      expired++;
      await audit(null, "order.expired", { type: "Order", id: o.id }, { olderThanMinutes });
    } catch (e) {
      skipped++;
      console.error("expire order failed", o.id, e instanceof Error ? e.message : "unknown");
    }
  }
  return { scanned: orders.length, expired, skipped };
}
