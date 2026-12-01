import { Prisma } from "@/generated/prisma/client";
import { buildCohortMatrix, maskEmail, ratio, type CohortMatrix } from "./aggregate";
import type { ReportContext } from "./range";
import { LOCAL_TS, PAID, ROW_CAP, bucketSql, inRange, num, runSql } from "./sql";
import { addDays, bucketLabel, enumerateBuckets, istYmd, type Granularity } from "./time";
import type { TableData } from "./types";

const PAID_P = Prisma.raw(`p."status" IN ('PAID','FULFILLED')`);

export interface NewReturningPoint {
  key: string;
  label: string;
  newOrders: number;
  returningOrders: number;
  newRevenue: number;
  returningRevenue: number;
}

export interface NewReturningData {
  granularity: Granularity;
  points: NewReturningPoint[];
  totals: { newOrders: number; returningOrders: number; newRevenue: number; returningRevenue: number; returningShare: number };
  /** Guest checkouts (no customer record) cannot be linked across orders, so each counts as new. */
  note: string;
}

/** New vs returning, judged by whether the order is the customer's first paid order ever. */
export async function loadNewReturning(ctx: ReportContext): Promise<NewReturningData> {
  const g = ctx.granularity;
  const rows = await runSql<{
    k: string;
    new_orders: unknown;
    ret_orders: unknown;
    new_rev: unknown;
    ret_rev: unknown;
  }>(Prisma.sql`
    WITH w AS (
      SELECT o."customerId" AS cid, o."createdAt" AS ts, o."totalPaise" AS v, ${bucketSql(g)} AS k
      FROM "Order" o WHERE ${PAID} AND ${inRange(ctx.current.start, ctx.current.end)}
    ), f AS (
      SELECT p."customerId" AS cid, MIN(p."createdAt") AS ft FROM "Order" p
      WHERE ${PAID_P} AND p."customerId" IN (SELECT cid FROM w WHERE cid IS NOT NULL) GROUP BY 1
    )
    SELECT w.k,
      (COUNT(*) FILTER (WHERE w.cid IS NULL OR w.ts <= f.ft))::int AS new_orders,
      (COUNT(*) FILTER (WHERE w.cid IS NOT NULL AND w.ts > f.ft))::int AS ret_orders,
      COALESCE(SUM(w.v) FILTER (WHERE w.cid IS NULL OR w.ts <= f.ft), 0)::float8 AS new_rev,
      COALESCE(SUM(w.v) FILTER (WHERE w.cid IS NOT NULL AND w.ts > f.ft), 0)::float8 AS ret_rev
    FROM w LEFT JOIN f ON f.cid = w.cid
    GROUP BY 1 ORDER BY 1 LIMIT ${ROW_CAP}`);
  const by = new Map(rows.map((r) => [r.k, r]));
  const points = enumerateBuckets(ctx.current.from, ctx.current.to, g).map((key) => {
    const r = by.get(key);
    return {
      key,
      label: bucketLabel(key, g),
      newOrders: num(r?.new_orders),
      returningOrders: num(r?.ret_orders),
      newRevenue: num(r?.new_rev),
      returningRevenue: num(r?.ret_rev),
    };
  });
  const t = points.reduce(
    (a, p) => ({
      newOrders: a.newOrders + p.newOrders,
      returningOrders: a.returningOrders + p.returningOrders,
      newRevenue: a.newRevenue + p.newRevenue,
      returningRevenue: a.returningRevenue + p.returningRevenue,
    }),
    { newOrders: 0, returningOrders: 0, newRevenue: 0, returningRevenue: 0 },
  );
  return {
    granularity: g,
    points,
    totals: { ...t, returningShare: ratio(t.returningOrders, t.newOrders + t.returningOrders) },
    note: "Guest checkouts cannot be linked across orders, so each counts as a new customer.",
  };
}

export function newReturningTable(d: NewReturningData): TableData {
  return {
    headers: ["Period", "New orders", "Returning orders", "New revenue (INR)", "Returning revenue (INR)"],
    rows: d.points.map((p) => [p.key, p.newOrders, p.returningOrders, p.newRevenue / 100, p.returningRevenue / 100]),
  };
}

export interface CohortData extends CohortMatrix {
  months: number;
  note: string;
}

/** Retention by first-order month for the last 12 months (registered customers; independent of the date picker). */
export async function loadCohorts(): Promise<CohortData> {
  const months = 12;
  const nowMonth = `${istYmd().slice(0, 8)}01`;
  let cutoff = nowMonth;
  for (let i = 0; i < months - 1; i++) cutoff = `${addDays(cutoff, -1).slice(0, 8)}01`;
  const rows = await runSql<{ cohort: string; off: unknown; n: unknown }>(Prisma.sql`
    WITH paid AS (
      SELECT o."customerId" AS cid, date_trunc('month', ${LOCAL_TS})::date AS m
      FROM "Order" o WHERE ${PAID} AND o."customerId" IS NOT NULL
    ), f AS (
      SELECT cid, MIN(m) AS cohort FROM paid GROUP BY cid HAVING MIN(m) >= ${cutoff}::date
    )
    SELECT to_char(f.cohort, 'YYYY-MM-DD') AS cohort,
           ((EXTRACT(YEAR FROM p.m) - EXTRACT(YEAR FROM f.cohort)) * 12 + EXTRACT(MONTH FROM p.m) - EXTRACT(MONTH FROM f.cohort))::int AS off,
           COUNT(DISTINCT p.cid)::int AS n
    FROM paid p JOIN f ON f.cid = p.cid
    GROUP BY 1, 2 LIMIT 500`);
  const matrix = buildCohortMatrix(
    rows.map((r) => ({ cohort: r.cohort, offset: num(r.off), customers: num(r.n) })),
    nowMonth,
    months - 1,
  );
  return { ...matrix, months, note: "Registered customers only, grouped by the month of their first paid order. Greyed cells have not happened yet." };
}

export function cohortTable(d: CohortData): TableData {
  return {
    headers: ["Cohort", "Customers", ...Array.from({ length: d.maxOffset + 1 }, (_, i) => `Month ${i}`)],
    rows: d.cohorts.map((c) => [c.key.slice(0, 7), c.size, ...c.retention.map((r) => (r === null ? null : Math.round(r * 1000) / 10))]),
  };
}

export interface TopCustomer {
  name: string;
  /** Partially masked. */
  email: string;
  orders: number;
  ltv: number;
  lastOrderAt: string;
}

const shortName = (n: string | null): string => {
  const parts = (n ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "Customer";
  return parts.length === 1 ? parts[0] : `${parts[0]} ${parts[parts.length - 1][0]}.`;
};

export async function loadTopCustomers(): Promise<TopCustomer[]> {
  const rows = await runSql<{ name: string | null; email: string; orders: unknown; ltv: unknown; last: Date }>(Prisma.sql`
    SELECT c."name" AS name, c."email" AS email, COUNT(*)::int AS orders,
           COALESCE(SUM(o."totalPaise"), 0)::float8 AS ltv, MAX(o."createdAt") AS last
    FROM "Order" o JOIN "Customer" c ON c."id" = o."customerId"
    WHERE ${PAID}
    GROUP BY c."id", c."name", c."email" ORDER BY ltv DESC LIMIT 10`);
  return rows.map((r) => ({
    name: shortName(r.name),
    email: maskEmail(r.email),
    orders: num(r.orders),
    ltv: num(r.ltv),
    lastOrderAt: new Date(r.last).toISOString(),
  }));
}

export function topCustomersTable(rows: TopCustomer[]): TableData {
  return { headers: ["Customer", "Email (masked)", "Orders", "Lifetime value (INR)"], rows: rows.map((r) => [r.name, r.email, r.orders, r.ltv / 100]) };
}

export interface RepeatData {
  buyers: number;
  repeaters: number;
  rate: number;
}

/** Of registered customers who bought in range, the share who have 2+ paid orders lifetime. */
export async function loadRepeat(ctx: ReportContext): Promise<RepeatData> {
  const rows = await runSql<{ buyers: unknown; repeaters: unknown }>(Prisma.sql`
    WITH w AS (
      SELECT DISTINCT o."customerId" AS cid FROM "Order" o
      WHERE ${PAID} AND o."customerId" IS NOT NULL AND ${inRange(ctx.current.start, ctx.current.end)}
    ), l AS (
      SELECT p."customerId" AS cid, COUNT(*) AS n FROM "Order" p
      WHERE ${PAID_P} AND p."customerId" IN (SELECT cid FROM w) GROUP BY 1
    )
    SELECT COUNT(*)::int AS buyers, (COUNT(*) FILTER (WHERE n >= 2))::int AS repeaters FROM l`);
  const buyers = num(rows[0]?.buyers);
  const repeaters = num(rows[0]?.repeaters);
  return { buyers, repeaters, rate: ratio(repeaters, buyers) };
}

export function repeatTable(d: RepeatData): TableData {
  return { headers: ["Buyers in range", "Repeat buyers", "Repeat rate %"], rows: [[d.buyers, d.repeaters, Math.round(d.rate * 1000) / 10]] };
}
