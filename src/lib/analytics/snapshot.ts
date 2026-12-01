import { db } from "@/lib/db";
import { getLiveCounts, getRecentOrders, type RecentOrder } from "./store";
import { loadLatestOrders, loadTodayVsYesterday, type LatestOrder, type TodayVsYesterday } from "@/lib/reporting/live";

export interface LiveSnapshot {
  activeUsers: number;
  activeCarts: number;
  revenueTodayPaise: number;
  ordersToday: number;
  recentOrders: RecentOrder[];
  /** Additive: hourly paid orders/revenue for today and yesterday (IST) from the database. */
  todayByHour: TodayVsYesterday | null;
  /** Additive: latest paid orders from the database (no customer data). */
  latestOrders: LatestOrder[];
  ts: number;
}

// IST start of day (store is INR). Postgres totals are cached briefly.
const IST_MS = 5.5 * 3600_000;
function startOfTodayIst(): Date {
  const shifted = new Date(Date.now() + IST_MS);
  shifted.setUTCHours(0, 0, 0, 0);
  return new Date(shifted.getTime() - IST_MS);
}

type Agg = { at: number; revenue: number; orders: number };
const g = globalThis as unknown as { __dashAgg?: Agg };

async function todayTotals(fallback: { revenue: number; orders: number }): Promise<Agg> {
  const c = g.__dashAgg;
  if (c && Date.now() - c.at < 15_000) return c;
  let next: Agg;
  try {
    const agg = await db.order.aggregate({
      where: { status: { in: ["PAID", "FULFILLED"] }, createdAt: { gte: startOfTodayIst() } },
      _sum: { totalPaise: true },
      _count: { _all: true },
    });
    next = { at: Date.now(), revenue: agg._sum.totalPaise ?? 0, orders: agg._count._all };
  } catch {
    next = { at: Date.now(), revenue: fallback.revenue, orders: fallback.orders };
  }
  g.__dashAgg = next;
  return next;
}

type Extra = { at: number; todayByHour: TodayVsYesterday | null; latestOrders: LatestOrder[] };
const gx = globalThis as unknown as { __dashExtra?: Extra };

async function liveExtra(): Promise<Extra> {
  const c = gx.__dashExtra;
  if (c && Date.now() - c.at < 15_000) return c;
  let next: Extra;
  try {
    const [todayByHour, latestOrders] = await Promise.all([loadTodayVsYesterday(), loadLatestOrders(10)]);
    next = { at: Date.now(), todayByHour, latestOrders };
  } catch {
    next = { at: Date.now(), todayByHour: c?.todayByHour ?? null, latestOrders: c?.latestOrders ?? [] };
  }
  gx.__dashExtra = next;
  return next;
}

export async function getLiveSnapshot(): Promise<LiveSnapshot> {
  const [counts, recentOrders] = await Promise.all([getLiveCounts(), getRecentOrders(10)]);
  const [totals, extra] = await Promise.all([
    todayTotals({ revenue: counts.revenueTodayPaise, orders: counts.ordersToday }),
    liveExtra(),
  ]);
  return {
    activeUsers: counts.activeUsers,
    activeCarts: counts.activeCarts,
    revenueTodayPaise: totals.revenue,
    ordersToday: totals.orders,
    recentOrders,
    todayByHour: extra.todayByHour,
    latestOrders: extra.latestOrders,
    ts: Date.now(),
  };
}
