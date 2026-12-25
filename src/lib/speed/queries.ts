// Server only: dashboard reads. Percentiles are computed in Postgres.
import { db } from "@/lib/db";
import { RANGES, type RangeKey } from "./thresholds";

const sinceFor = (range: RangeKey) => new Date(Date.now() - RANGES[range] * 3_600_000);

export type VitalRow = { name: string; device: string | null; p75: number; samples: number };
export type PageRow = { path: string; p75: number; samples: number };

export async function getVitals(range: RangeKey) {
  const since = sinceFor(range);
  const [rows, slowPages] = await Promise.all([
    db.$queryRaw<VitalRow[]>`
      SELECT name, device, percentile_cont(0.75) WITHIN GROUP (ORDER BY value) AS p75, count(*)::int AS samples
      FROM "PerfSample" WHERE kind = 'vital' AND "createdAt" >= ${since}
      GROUP BY name, device`,
    db.$queryRaw<PageRow[]>`
      SELECT path, percentile_cont(0.75) WITHIN GROUP (ORDER BY value) AS p75, count(*)::int AS samples
      FROM "PerfSample" WHERE kind = 'vital' AND name = 'LCP' AND "createdAt" >= ${since}
      GROUP BY path ORDER BY p75 DESC LIMIT 10`,
  ]);
  return { rows, slowPages };
}

export type ApiStats = { p50: number | null; p95: number | null; total: number; errors: number; clientErrors: number };
export type ApiRouteRow = ApiStats & { name: string };

export async function getApiStats(range: RangeKey) {
  const since = sinceFor(range);
  const [overall, routes] = await Promise.all([
    db.$queryRaw<ApiStats[]>`
      SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY value) AS p50,
             percentile_cont(0.95) WITHIN GROUP (ORDER BY value) AS p95,
             count(*)::int AS total,
             (count(*) FILTER (WHERE status >= 500))::int AS errors,
             (count(*) FILTER (WHERE status >= 400 AND status < 500))::int AS "clientErrors"
      FROM "PerfSample" WHERE kind = 'api' AND "createdAt" >= ${since}`,
    db.$queryRaw<ApiRouteRow[]>`
      SELECT name,
             percentile_cont(0.5) WITHIN GROUP (ORDER BY value) AS p50,
             percentile_cont(0.95) WITHIN GROUP (ORDER BY value) AS p95,
             count(*)::int AS total,
             (count(*) FILTER (WHERE status >= 500))::int AS errors,
             (count(*) FILTER (WHERE status >= 400 AND status < 500))::int AS "clientErrors"
      FROM "PerfSample" WHERE kind = 'api' AND "createdAt" >= ${since}
      GROUP BY name ORDER BY p95 DESC LIMIT 10`,
  ]);
  return { overall: overall[0] ?? { p50: null, p95: null, total: 0, errors: 0, clientErrors: 0 }, routes };
}

export type TrendRow = { bucket: Date; lcp: number | null; api: number | null };

export async function getTrend(range: RangeKey): Promise<TrendRow[]> {
  const unit = range === "24h" ? "hour" : "day";
  return db.$queryRaw<TrendRow[]>`
    SELECT date_trunc(${unit}, "createdAt") AS bucket,
           percentile_cont(0.75) WITHIN GROUP (ORDER BY value) FILTER (WHERE kind = 'vital' AND name = 'LCP') AS lcp,
           percentile_cont(0.95) WITHIN GROUP (ORDER BY value) FILTER (WHERE kind = 'api') AS api
    FROM "PerfSample" WHERE "createdAt" >= ${sinceFor(range)}
    GROUP BY 1 ORDER BY 1`;
}

/** Median of three SELECT 1 round trips, in milliseconds. */
export async function getDbLatency(): Promise<number> {
  const times: number[] = [];
  for (let i = 0; i < 3; i++) {
    const start = performance.now();
    await db.$queryRaw`SELECT 1`;
    times.push(performance.now() - start);
  }
  return times.sort((a, b) => a - b)[1];
}
