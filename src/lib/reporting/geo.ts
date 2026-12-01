import { Prisma } from "@/generated/prisma/client";
import type { ReportContext } from "./range";
import { PAID, inRange, num, runSql } from "./sql";
import type { ShareRow, TableData } from "./types";

const clean = (field: "state" | "city") =>
  Prisma.raw(`COALESCE(NULLIF(initcap(lower(btrim(o."shippingAddress"->>'${field}'))), ''), 'Unknown')`);

type GRow = { k: string; sub?: string | null; orders: unknown; revenue: unknown };

/** Revenue by shipping state (Order.shippingAddress JSON). */
export async function loadStates(ctx: ReportContext): Promise<ShareRow[]> {
  const rows = await runSql<GRow>(Prisma.sql`
    SELECT ${clean("state")} AS k, COUNT(*)::int AS orders, COALESCE(SUM(o."totalPaise"), 0)::float8 AS revenue
    FROM "Order" o WHERE ${PAID} AND ${inRange(ctx.current.start, ctx.current.end)}
    GROUP BY 1 ORDER BY 3 DESC LIMIT 15`);
  return rows.map((r) => ({ key: r.k, label: r.k, orders: num(r.orders), revenue: num(r.revenue) }));
}

export async function loadCities(ctx: ReportContext): Promise<ShareRow[]> {
  const rows = await runSql<GRow>(Prisma.sql`
    SELECT ${clean("city")} AS k, ${clean("state")} AS sub, COUNT(*)::int AS orders, COALESCE(SUM(o."totalPaise"), 0)::float8 AS revenue
    FROM "Order" o WHERE ${PAID} AND ${inRange(ctx.current.start, ctx.current.end)}
    GROUP BY 1, 2 ORDER BY 4 DESC LIMIT 15`);
  return rows.map((r) => ({
    key: `${r.k}|${r.sub ?? ""}`,
    label: r.sub && r.sub !== "Unknown" ? `${r.k}, ${r.sub}` : r.k,
    orders: num(r.orders),
    revenue: num(r.revenue),
  }));
}

export const geoTable = (label: string) => (rows: ShareRow[]): TableData => ({
  headers: [label, "Orders", "Revenue (INR)"],
  rows: rows.map((r) => [r.label, r.orders, r.revenue / 100]),
});
