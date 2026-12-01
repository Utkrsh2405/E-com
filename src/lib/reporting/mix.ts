import { Prisma } from "@/generated/prisma/client";
import type { ReportContext } from "./range";
import { PAID, inRange, num, runSql } from "./sql";
import type { ShareRow, TableData } from "./types";

const titleCase = (s: string) => s.toLowerCase().replace(/(^|[\s_-])([a-z])/g, (_, a: string, b: string) => `${a === "_" || a === "-" ? " " : a}${b.toUpperCase()}`);

/** Order status mix across all orders created in range (revenue = order totals). */
export async function loadStatusMix(ctx: ReportContext): Promise<ShareRow[]> {
  const rows = await runSql<{ k: string; orders: unknown; revenue: unknown }>(Prisma.sql`
    SELECT o."status"::text AS k, COUNT(*)::int AS orders, COALESCE(SUM(o."totalPaise"), 0)::float8 AS revenue
    FROM "Order" o WHERE ${inRange(ctx.current.start, ctx.current.end)}
    GROUP BY 1 ORDER BY 2 DESC LIMIT 20`);
  return rows.map((r) => ({ key: r.k, label: titleCase(r.k), orders: num(r.orders), revenue: num(r.revenue) }));
}

/** Payment method mix over paid orders. */
export async function loadPaymentMix(ctx: ReportContext): Promise<ShareRow[]> {
  const rows = await runSql<{ k: string; orders: unknown; revenue: unknown }>(Prisma.sql`
    SELECT COALESCE(NULLIF(btrim(o."paymentMethod"), ''), 'unknown') AS k, COUNT(*)::int AS orders,
           COALESCE(SUM(o."totalPaise"), 0)::float8 AS revenue
    FROM "Order" o WHERE ${PAID} AND ${inRange(ctx.current.start, ctx.current.end)}
    GROUP BY 1 ORDER BY 3 DESC LIMIT 20`);
  return rows.map((r) => ({ key: r.k, label: titleCase(r.k), orders: num(r.orders), revenue: num(r.revenue) }));
}

export function shareTable(label: string) {
  return (rows: ShareRow[]): TableData => ({
    headers: [label, "Orders", "Revenue (INR)"],
    rows: rows.map((r) => [r.label, r.orders, r.revenue / 100]),
  });
}
