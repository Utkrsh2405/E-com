import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { buildWhere, sanitizeRules, type SegmentRule } from "./segments";
import { PAGE_SIZE, type SortKey } from "./filters";

// Orders counted per customer: everything except DRAFT/CANCELLED/REFUNDED-only noise -> PENDING, PAID, FULFILLED.
// Spent = captured value (PAID, FULFILLED). NOTE: sums are in each order's own currency minor units; in multi-currency
// stores treat Total spent as indicative (the UI labels it so).
const STATS = Prisma.sql`
  LEFT JOIN (
    SELECT "customerId" AS cid,
           COUNT(*) FILTER (WHERE status IN ('PENDING','PAID','FULFILLED'))::int AS orders,
           COUNT(*) FILTER (WHERE status IN ('PAID','FULFILLED'))::int AS paid_orders,
           COALESCE(SUM("totalPaise") FILTER (WHERE status IN ('PAID','FULFILLED')), 0)::float8 AS spent,
           MAX("createdAt") FILTER (WHERE status IN ('PENDING','PAID','FULFILLED')) AS last_order
    FROM "Order" WHERE "customerId" IS NOT NULL AND status <> 'DRAFT' GROUP BY "customerId"
  ) s ON s.cid = c.id
  LEFT JOIN LATERAL (SELECT "country", "state" FROM "Address" WHERE "customerId" = c.id ORDER BY id LIMIT 1) ad ON TRUE`;

const ORDER_BY: Record<SortKey, Prisma.Sql> = {
  newest: Prisma.sql`c."createdAt" DESC, c.id`,
  spent: Prisma.sql`COALESCE(s.spent, 0) DESC, c.id`,
  orders: Prisma.sql`COALESCE(s.orders, 0) DESC, c.id`,
  last_order: Prisma.sql`s.last_order DESC NULLS LAST, c.id`,
  name: Prisma.sql`LOWER(COALESCE(c."name", c."email")) ASC, c.id`,
};

export type CustomerRow = {
  id: string;
  name: string | null;
  email: string;
  phone: string | null;
  tags: string[];
  marketingConsent: boolean;
  createdAt: Date;
  orders: number;
  spent: number;
  aov: number;
  lastOrder: Date | null;
  country: string | null;
  state: string | null;
};

type Raw = Omit<CustomerRow, "aov"> & { paid_orders: number };

export async function listCustomers(opts: { rules: SegmentRule[]; q?: string; sort: SortKey; page: number; pageSize?: number }): Promise<{ rows: CustomerRow[]; total: number }> {
  const size = opts.pageSize ?? PAGE_SIZE;
  const where = buildWhere(opts.rules, opts.q);
  const [rows, count] = await Promise.all([
    db.$queryRaw<Raw[]>`
      SELECT c.id, c.name, c.email, c.phone, c.tags, c."marketingConsent", c."createdAt",
             COALESCE(s.orders, 0)::int AS orders, COALESCE(s.spent, 0)::float8 AS spent, COALESCE(s.paid_orders, 0)::int AS paid_orders,
             s.last_order AS "lastOrder", ad.country, ad.state
      FROM "Customer" c ${STATS}
      WHERE ${where}
      ORDER BY ${ORDER_BY[opts.sort]}
      LIMIT ${size} OFFSET ${(opts.page - 1) * size}`,
    db.$queryRaw<{ n: number }[]>`SELECT COUNT(*)::int AS n FROM "Customer" c ${STATS} WHERE ${where}`,
  ]);
  return {
    total: count[0]?.n ?? 0,
    rows: rows.map((r) => ({ ...r, aov: r.paid_orders > 0 ? Math.round(r.spent / r.paid_orders) : 0 })),
  };
}

export async function countCustomers(rules: SegmentRule[]): Promise<number> {
  const rows = await db.$queryRaw<{ n: number }[]>`SELECT COUNT(*)::int AS n FROM "Customer" c ${STATS} WHERE ${buildWhere(rules)}`;
  return rows[0]?.n ?? 0;
}

export async function listSegments() {
  const rows = await db.customerSegment.findMany({ orderBy: { createdAt: "asc" }, take: 100 });
  return rows.map((r) => ({ id: r.id, name: r.name, rules: sanitizeRules(r.rules) }));
}
