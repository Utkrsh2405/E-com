import { Prisma } from "@/generated/prisma/client";
import { ratio } from "./aggregate";
import { alignByIndex, pctDelta, type ReportContext, type Window } from "./range";
import { PAID, ROW_CAP, bucketSql, inRange, num, runSql } from "./sql";
import { bucketLabel, enumerateBuckets, type Granularity } from "./time";
import type { TableData } from "./types";

export interface SeriesPoint {
  key: string;
  label: string;
  /** Paise from PAID + FULFILLED orders. */
  revenue: number;
  orders: number;
  units: number;
  aov: number;
  /** Paise from REFUNDED orders. */
  refunds: number;
  refundCount: number;
  cancelled: number;
  /** Every non-draft order created, for rate denominators. */
  placed: number;
}

export interface Totals {
  revenue: number;
  orders: number;
  units: number;
  aov: number;
  refunds: number;
  refundCount: number;
  cancelled: number;
  placed: number;
  /** Refunded orders / (paid + refunded orders). */
  refundRate: number;
  /** Cancelled / all orders created. */
  cancelRate: number;
}

export function sumTotals(points: readonly (SeriesPoint | null)[]): Totals {
  const t = { revenue: 0, orders: 0, units: 0, refunds: 0, refundCount: 0, cancelled: 0, placed: 0 };
  for (const p of points) {
    if (!p) continue;
    t.revenue += p.revenue;
    t.orders += p.orders;
    t.units += p.units;
    t.refunds += p.refunds;
    t.refundCount += p.refundCount;
    t.cancelled += p.cancelled;
    t.placed += p.placed;
  }
  return {
    ...t,
    aov: ratio(t.revenue, t.orders),
    refundRate: ratio(t.refundCount, t.orders + t.refundCount),
    cancelRate: ratio(t.cancelled, t.placed),
  };
}

type Row = {
  k: string;
  revenue: unknown;
  orders: unknown;
  units: unknown;
  refunds: unknown;
  refunded: unknown;
  cancelled: unknown;
  placed: unknown;
};

/** Zero-filled series for one window. */
export async function fetchSeries(win: Window, g: Granularity): Promise<SeriesPoint[]> {
  const rows = await runSql<Row>(Prisma.sql`
    SELECT ${bucketSql(g)} AS k,
      COALESCE(SUM(o."totalPaise") FILTER (WHERE ${PAID}), 0)::float8 AS revenue,
      (COUNT(*) FILTER (WHERE ${PAID}))::int AS orders,
      COALESCE(SUM(u.units) FILTER (WHERE ${PAID}), 0)::float8 AS units,
      COALESCE(SUM(o."totalPaise") FILTER (WHERE o."status" = 'REFUNDED'), 0)::float8 AS refunds,
      (COUNT(*) FILTER (WHERE o."status" = 'REFUNDED'))::int AS refunded,
      (COUNT(*) FILTER (WHERE o."status" = 'CANCELLED'))::int AS cancelled,
      (COUNT(*) FILTER (WHERE o."status" <> 'DRAFT'))::int AS placed
    FROM "Order" o
    LEFT JOIN LATERAL (SELECT SUM(oi."quantity") AS units FROM "OrderItem" oi WHERE oi."orderId" = o."id") u ON true
    WHERE ${inRange(win.start, win.end)}
    GROUP BY 1 ORDER BY 1 LIMIT ${ROW_CAP}`);
  const by = new Map(rows.map((r) => [r.k, r]));
  return enumerateBuckets(win.from, win.to, g).map((key) => {
    const r = by.get(key);
    const revenue = num(r?.revenue);
    const orders = num(r?.orders);
    return {
      key,
      label: bucketLabel(key, g),
      revenue,
      orders,
      units: num(r?.units),
      aov: ratio(revenue, orders),
      refunds: num(r?.refunds),
      refundCount: num(r?.refunded),
      cancelled: num(r?.cancelled),
      placed: num(r?.placed),
    };
  });
}

export interface TimeseriesData {
  granularity: Granularity;
  current: SeriesPoint[];
  /** Comparison points aligned to `current` by bucket index; null where the comparison period is shorter. */
  compare: (SeriesPoint | null)[] | null;
  compareLabel: string | null;
  totals: Totals;
  compareTotals: Totals | null;
  deltas: Record<"revenue" | "orders" | "units" | "aov" | "refunds" | "refundRate" | "cancelRate", number | null> | null;
}

export async function loadTimeseries(ctx: ReportContext): Promise<TimeseriesData> {
  const g = ctx.granularity;
  const [current, prev] = await Promise.all([
    fetchSeries(ctx.current, g),
    ctx.compare ? fetchSeries(ctx.compare, g) : Promise.resolve(null),
  ]);
  const compare = prev ? alignByIndex(current.length, prev) : null;
  const totals = sumTotals(current);
  const compareTotals = prev ? sumTotals(prev) : null;
  const d = (k: keyof Totals) => (compareTotals ? pctDelta(totals[k], compareTotals[k]) : null);
  return {
    granularity: g,
    current,
    compare,
    compareLabel: ctx.compare ? (ctx.compare.mode === "year" ? "Same period last year" : "Previous period") : null,
    totals,
    compareTotals,
    deltas: compareTotals
      ? {
          revenue: d("revenue"),
          orders: d("orders"),
          units: d("units"),
          aov: d("aov"),
          refunds: d("refunds"),
          refundRate: d("refundRate"),
          cancelRate: d("cancelRate"),
        }
      : null,
  };
}

export function timeseriesTable(d: TimeseriesData): TableData {
  return {
    headers: ["Period", "Revenue (INR)", "Orders", "Units", "AOV (INR)", "Refunds (INR)", "Refunded orders", "Cancelled orders"],
    rows: d.current.map((p) => [p.key, p.revenue / 100, p.orders, p.units, p.aov / 100, p.refunds / 100, p.refundCount, p.cancelled]),
  };
}
