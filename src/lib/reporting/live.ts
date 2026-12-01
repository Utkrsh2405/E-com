import { Prisma } from "@/generated/prisma/client";
import { getLiveCounts } from "@/lib/analytics/store";
import { PAID, bucketSql, num, runSql } from "./sql";
import { addDays, istStartOfDay, istYmd } from "./time";
import type { TableData } from "./types";

export interface HourSeries {
  orders: number[];
  /** Paise. */
  revenue: number[];
}

export interface TodayVsYesterday {
  today: HourSeries;
  yesterday: HourSeries;
  /** Current hour in IST (0-23); today's later hours are in the future. */
  currentHour: number;
  todayYmd: string;
}

const empty = (): HourSeries => ({ orders: new Array<number>(24).fill(0), revenue: new Array<number>(24).fill(0) });

/** Hour-by-hour paid orders and revenue for today and yesterday (IST). Stored data, not live counters. */
export async function loadTodayVsYesterday(now = new Date()): Promise<TodayVsYesterday> {
  const todayYmd = istYmd(now);
  const yYmd = addDays(todayYmd, -1);
  const start = istStartOfDay(yYmd);
  const end = istStartOfDay(addDays(todayYmd, 1));
  const rows = await runSql<{ k: string; orders: unknown; revenue: unknown }>(Prisma.sql`
    SELECT ${bucketSql("hour")} AS k, COUNT(*)::int AS orders, COALESCE(SUM(o."totalPaise"), 0)::float8 AS revenue
    FROM "Order" o WHERE ${PAID} AND o."createdAt" >= ${start} AND o."createdAt" < ${end}
    GROUP BY 1 LIMIT 100`);
  const today = empty();
  const yesterday = empty();
  for (const r of rows) {
    const day = r.k.slice(0, 10);
    const h = Number(r.k.slice(11, 13));
    if (!Number.isInteger(h) || h < 0 || h > 23) continue;
    const t = day === todayYmd ? today : day === yYmd ? yesterday : null;
    if (!t) continue;
    t.orders[h] += num(r.orders);
    t.revenue[h] += num(r.revenue);
  }
  const currentHour = Number(new Date(+now + 19_800_000).getUTCHours());
  return { today, yesterday, currentHour, todayYmd };
}

export interface LatestOrder {
  number: number;
  totalPaise: number;
  createdAt: string;
}

/** Newest paid orders straight from the database (no customer data). */
export async function loadLatestOrders(limit = 10): Promise<LatestOrder[]> {
  const n = Math.max(1, Math.min(25, Math.floor(limit)));
  const rows = await runSql<{ number: unknown; total: unknown; at: Date }>(Prisma.sql`
    SELECT o."number" AS number, o."totalPaise" AS total, o."createdAt" AS at
    FROM "Order" o WHERE ${PAID} ORDER BY o."createdAt" DESC LIMIT ${n}`);
  return rows.map((r) => ({ number: num(r.number), totalPaise: num(r.total), createdAt: new Date(r.at).toISOString() }));
}

export interface LiveCounters {
  activeUsers: number;
  activeCarts: number;
  /** Carts / active sessions right now. A live proxy, NOT the historical conversion rate (sessions are not stored). */
  liveCartRate: number | null;
}

export async function loadLiveCounters(): Promise<LiveCounters> {
  const c = await getLiveCounts();
  return {
    activeUsers: c.activeUsers,
    activeCarts: c.activeCarts,
    liveCartRate: c.activeUsers > 0 ? Math.min(1, c.activeCarts / c.activeUsers) : null,
  };
}

export function todayVsYesterdayTable(d: TodayVsYesterday): TableData {
  return {
    headers: ["Hour (IST)", "Today orders", "Today revenue (INR)", "Yesterday orders", "Yesterday revenue (INR)"],
    rows: Array.from({ length: 24 }, (_, h) => [h, d.today.orders[h], d.today.revenue[h] / 100, d.yesterday.orders[h], d.yesterday.revenue[h] / 100]),
  };
}
