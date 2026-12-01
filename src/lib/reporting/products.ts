import { Prisma } from "@/generated/prisma/client";
import type { ReportContext } from "./range";
import { PAID, inRange, num, runSql } from "./sql";
import type { TableData } from "./types";

const LINE = Prisma.raw(`(oi."quantity"::bigint * oi."pricePaise")`);

export interface ProductRow {
  key: string;
  title: string;
  subtitle?: string;
  units: number;
  orders: number;
  revenue: number;
  stock?: number | null;
}

type PRow = { k: string; title: string; sub: string | null; units: unknown; orders: unknown; revenue: unknown; stock?: unknown };
const toRow = (r: PRow): ProductRow => ({
  key: r.k,
  title: r.title,
  subtitle: r.sub ?? undefined,
  units: num(r.units),
  orders: num(r.orders),
  revenue: num(r.revenue),
  stock: r.stock === null || r.stock === undefined ? null : num(r.stock),
});

export async function loadTopProducts(ctx: ReportContext): Promise<ProductRow[]> {
  const rows = await runSql<PRow>(Prisma.sql`
    SELECT COALESCE(p."id", oi."sku") AS k, COALESCE(p."title", oi."title") AS title, p."slug" AS sub,
           SUM(oi."quantity")::int AS units, COUNT(DISTINCT o."id")::int AS orders, COALESCE(SUM(${LINE}), 0)::float8 AS revenue
    FROM "OrderItem" oi
    JOIN "Order" o ON o."id" = oi."orderId"
    LEFT JOIN "ProductVariant" pv ON pv."id" = oi."variantId"
    LEFT JOIN "Product" p ON p."id" = pv."productId"
    WHERE ${PAID} AND ${inRange(ctx.current.start, ctx.current.end)}
    GROUP BY 1, 2, 3 ORDER BY revenue DESC LIMIT 15`);
  return rows.map(toRow);
}

export async function loadVariants(ctx: ReportContext): Promise<ProductRow[]> {
  const rows = await runSql<PRow>(Prisma.sql`
    SELECT oi."sku" AS k, MAX(oi."title") AS title, oi."sku" AS sub,
           SUM(oi."quantity")::int AS units, COUNT(DISTINCT o."id")::int AS orders, COALESCE(SUM(${LINE}), 0)::float8 AS revenue,
           MAX(pv."stock")::int AS stock
    FROM "OrderItem" oi
    JOIN "Order" o ON o."id" = oi."orderId"
    LEFT JOIN "ProductVariant" pv ON pv."id" = oi."variantId"
    WHERE ${PAID} AND ${inRange(ctx.current.start, ctx.current.end)}
    GROUP BY oi."sku" ORDER BY revenue DESC LIMIT 20`);
  return rows.map(toRow);
}

/** A product in several collections counts toward each of them, so rows can sum to more than total revenue. */
export async function loadCollections(ctx: ReportContext): Promise<ProductRow[]> {
  const rows = await runSql<PRow>(Prisma.sql`
    SELECT c."id" AS k, c."title" AS title, c."slug" AS sub,
           SUM(oi."quantity")::int AS units, COUNT(DISTINCT o."id")::int AS orders, COALESCE(SUM(${LINE}), 0)::float8 AS revenue
    FROM "OrderItem" oi
    JOIN "Order" o ON o."id" = oi."orderId"
    JOIN "ProductVariant" pv ON pv."id" = oi."variantId"
    JOIN "ProductCollection" pc ON pc."productId" = pv."productId"
    JOIN "Collection" c ON c."id" = pc."collectionId"
    WHERE ${PAID} AND ${inRange(ctx.current.start, ctx.current.end)}
    GROUP BY c."id", c."title", c."slug" ORDER BY revenue DESC LIMIT 12`);
  return rows.map(toRow);
}

export interface LowStockRow {
  sku: string;
  title: string;
  stock: number;
  sold30: number;
  /** Days of cover at the trailing 30-day sales rate; null when nothing sold. */
  daysCover: number | null;
}

export const LOW_STOCK_THRESHOLD = 10;

/** Independent of the date picker: current stock vs trailing 30-day sales. */
export async function loadLowStock(): Promise<LowStockRow[]> {
  const since = new Date(Date.now() - 30 * 86_400_000);
  const rows = await runSql<{ sku: string; title: string; vt: string | null; stock: unknown; sold: unknown }>(Prisma.sql`
    SELECT pv."sku" AS sku, p."title" AS title, pv."title" AS vt, pv."stock"::int AS stock, COALESCE(s.units, 0)::int AS sold
    FROM "ProductVariant" pv
    JOIN "Product" p ON p."id" = pv."productId"
    LEFT JOIN LATERAL (
      SELECT SUM(oi."quantity") AS units FROM "OrderItem" oi JOIN "Order" o ON o."id" = oi."orderId"
      WHERE oi."variantId" = pv."id" AND ${PAID} AND o."createdAt" >= ${since}
    ) s ON true
    WHERE p."status" = 'ACTIVE' AND pv."stock" <= ${LOW_STOCK_THRESHOLD}
    ORDER BY pv."stock" ASC, sold DESC LIMIT 25`);
  return rows.map((r) => {
    const stock = num(r.stock);
    const sold30 = num(r.sold);
    return {
      sku: r.sku,
      title: r.vt ? `${r.title} - ${r.vt}` : r.title,
      stock,
      sold30,
      daysCover: sold30 > 0 ? Math.round((stock / (sold30 / 30)) * 10) / 10 : null,
    };
  });
}

export const productsTable = (label: string) => (rows: ProductRow[]): TableData => ({
  headers: [label, "Units", "Orders", "Revenue (INR)"],
  rows: rows.map((r) => [r.title, r.units, r.orders, r.revenue / 100]),
});

export function lowStockTable(rows: LowStockRow[]): TableData {
  return {
    headers: ["SKU", "Product", "Stock", "Sold (30d)", "Days of cover"],
    rows: rows.map((r) => [r.sku, r.title, r.stock, r.sold30, r.daysCover]),
  };
}
