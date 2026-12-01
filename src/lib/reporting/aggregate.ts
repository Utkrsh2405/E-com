// Pure aggregation helpers (heatmap, cohorts, masking). No DB access so they are unit-testable.

export interface HeatRow {
  /** 0 = Monday .. 6 = Sunday (IST). */
  dow: number;
  hour: number;
  orders: number;
  revenue: number;
}

export interface HeatmapData {
  orders: number[][]; // [dow][hour]
  revenue: number[][];
  maxOrders: number;
  maxRevenue: number;
  totalOrders: number;
  totalRevenue: number;
  peak: { dow: number; hour: number; orders: number } | null;
  byHour: { orders: number[]; revenue: number[] };
  byWeekday: { orders: number[]; revenue: number[] };
}

const grid = () => Array.from({ length: 7 }, () => new Array<number>(24).fill(0));

/** Fold sparse (dow,hour) rows into dense 7x24 matrices plus marginals. Out-of-range rows are ignored. */
export function buildHeatmap(rows: readonly HeatRow[]): HeatmapData {
  const orders = grid();
  const revenue = grid();
  for (const r of rows) {
    if (!Number.isInteger(r.dow) || r.dow < 0 || r.dow > 6 || !Number.isInteger(r.hour) || r.hour < 0 || r.hour > 23) continue;
    orders[r.dow][r.hour] += r.orders;
    revenue[r.dow][r.hour] += r.revenue;
  }
  let maxOrders = 0;
  let maxRevenue = 0;
  let totalOrders = 0;
  let totalRevenue = 0;
  let peak: HeatmapData["peak"] = null;
  const byHour = { orders: new Array<number>(24).fill(0), revenue: new Array<number>(24).fill(0) };
  const byWeekday = { orders: new Array<number>(7).fill(0), revenue: new Array<number>(7).fill(0) };
  for (let d = 0; d < 7; d++) {
    for (let h = 0; h < 24; h++) {
      const o = orders[d][h];
      const v = revenue[d][h];
      maxOrders = Math.max(maxOrders, o);
      maxRevenue = Math.max(maxRevenue, v);
      totalOrders += o;
      totalRevenue += v;
      byHour.orders[h] += o;
      byHour.revenue[h] += v;
      byWeekday.orders[d] += o;
      byWeekday.revenue[d] += v;
      if (o > 0 && (!peak || o > peak.orders)) peak = { dow: d, hour: h, orders: o };
    }
  }
  return { orders, revenue, maxOrders, maxRevenue, totalOrders, totalRevenue, peak, byHour, byWeekday };
}

/** Postgres EXTRACT(DOW) is 0=Sunday; convert to Monday-first. */
export const pgDowToMonday = (dow: number) => (dow + 6) % 7;

export interface CohortRow {
  /** Cohort month key YYYY-MM-01. */
  cohort: string;
  /** Months since first order (0 = acquisition month). */
  offset: number;
  customers: number;
}

export interface CohortMatrix {
  cohorts: { key: string; size: number; retention: (number | null)[] }[];
  maxOffset: number;
}

/**
 * Build a retention matrix: retention[k] = customers active k months after first order / cohort size.
 * Cells beyond the data horizon (`latestMonth`, YYYY-MM-01) are null (not yet observable), never 0.
 */
export function buildCohortMatrix(rows: readonly CohortRow[], latestMonth: string, maxOffset = 11): CohortMatrix {
  const monthIndex = (k: string) => Number(k.slice(0, 4)) * 12 + Number(k.slice(5, 7)) - 1;
  const by = new Map<string, Map<number, number>>();
  for (const r of rows) {
    if (r.offset < 0 || r.offset > maxOffset) continue;
    const m = by.get(r.cohort) ?? new Map<number, number>();
    m.set(r.offset, (m.get(r.offset) ?? 0) + r.customers);
    by.set(r.cohort, m);
  }
  const latest = monthIndex(latestMonth);
  const cohorts = [...by.keys()]
    .sort()
    .map((key) => {
      const m = by.get(key)!;
      const size = m.get(0) ?? 0;
      const observable = latest - monthIndex(key);
      const retention = Array.from({ length: maxOffset + 1 }, (_, k) =>
        k > observable || size === 0 ? null : (m.get(k) ?? 0) / size,
      );
      return { key, size, retention };
    });
  return { cohorts, maxOffset };
}

/** Partial email mask for display: "priya.sharma@gmail.com" -> "pr***@gm***.com". Never returns the full address. */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf("@");
  if (at < 1) return "***";
  const local = email.slice(0, at);
  const domain = email.slice(at + 1);
  const dot = domain.lastIndexOf(".");
  const host = dot > 0 ? domain.slice(0, dot) : domain;
  const tld = dot > 0 ? domain.slice(dot) : "";
  return `${local.slice(0, Math.min(2, Math.max(1, local.length - 1)))}***@${host.slice(0, 2)}***${tld}`;
}

/** Safe ratio. */
export const ratio = (n: number, d: number) => (d > 0 ? n / d : 0);

/** Cumulative running total. */
export function cumulative(values: readonly number[]): number[] {
  let s = 0;
  return values.map((v) => (s += v));
}

/** Build 24 hourly slots from sparse rows. */
export function fillHours(rows: readonly { hour: number; value: number }[]): number[] {
  const out = new Array<number>(24).fill(0);
  for (const r of rows) if (Number.isInteger(r.hour) && r.hour >= 0 && r.hour < 24) out[r.hour] += r.value;
  return out;
}
