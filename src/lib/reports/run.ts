import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import {
  DIMENSIONS,
  METRICS,
  parseIsoDate,
  type DimensionId,
  type MetricId,
  type ValueFormat,
} from "./catalog";
import type { ReportDefinition } from "./schema";

// Every SQL fragment below is a hard-coded constant keyed by a whitelisted id. User input only ever reaches
// the query as bound parameters (dates, slugs, payment methods, UTM sources, limit).
//
// Base grain: one row per OrderItem joined to its Order (alias o / oi). Money is integer paise.

const LINE = Prisma.sql`(oi."quantity"::bigint * oi."pricePaise")`;
const REFUNDED_LINE = Prisma.sql`(CASE WHEN o."status" = 'REFUNDED' THEN oi."quantity"::bigint * oi."pricePaise" ELSE 0 END)`;

const METRIC_SQL: Record<Exclude<MetricId, "sessions" | "conversion_rate" | "roas">, Prisma.Sql> = {
  gross_sales: Prisma.sql`COALESCE(SUM(${LINE}), 0)::float8`,
  refunds: Prisma.sql`COALESCE(SUM(${REFUNDED_LINE}), 0)::float8`,
  net_sales: Prisma.sql`COALESCE(SUM(${LINE}) - SUM(${REFUNDED_LINE}), 0)::float8`,
  orders: Prisma.sql`COUNT(DISTINCT o."id")::float8`,
  units: Prisma.sql`COALESCE(SUM(oi."quantity"), 0)::float8`,
  aov: Prisma.sql`COALESCE(ROUND(SUM(${LINE})::numeric / NULLIF(COUNT(DISTINCT o."id"), 0)), 0)::float8`,
};

const DIMENSION_SQL: Record<DimensionId, Prisma.Sql> = {
  date: Prisma.sql`to_char(o."createdAt", 'YYYY-MM-DD')`,
  collection: Prisma.sql`COALESCE(c."slug", '(none)')`,
  sku: Prisma.sql`oi."sku"`,
  utm_source: Prisma.sql`COALESCE(NULLIF(o."utm"->>'utm_source', ''), '(none)')`,
  utm_campaign: Prisma.sql`COALESCE(NULLIF(o."utm"->>'utm_campaign', ''), '(none)')`,
  state: Prisma.sql`COALESCE(NULLIF(o."shippingAddress"->>'state', ''), '(none)')`,
  payment_method: Prisma.sql`COALESCE(o."paymentMethod", '(none)')`,
};

// Column aliases come from the whitelist only; assert shape anyway.
const alias = (id: string) => {
  if (!/^[a-z_]+$/.test(id)) throw new Error("bad alias");
  return Prisma.raw(`"${id}"`);
};

export interface ReportColumn {
  key: string;
  label: string;
  kind: "dimension" | "metric";
  format: ValueFormat;
}

export interface ReportResult {
  columns: ReportColumn[];
  rows: Record<string, string | number>[];
  /** True when more rows existed than `limit`. */
  truncated: boolean;
  definition: ReportDefinition;
  generatedAt: string;
}

export function buildQuery(def: ReportDefinition, rowLimit: number): Prisma.Sql {
  const from = parseIsoDate(def.dateRange.from);
  const to = parseIsoDate(def.dateRange.to);
  if (!from || !to) throw new Error("Invalid date range");
  const toExclusive = new Date(to.getTime() + 86_400_000);

  const dimsOn = new Set<DimensionId>(def.dimensions);
  const collectionJoin = dimsOn.has("collection");
  const variantJoin = collectionJoin;

  const select = [
    ...def.dimensions.map((d) => Prisma.sql`${DIMENSION_SQL[d]} AS ${alias(d)}`),
    ...def.metrics.map((m) => {
      if (!(m in METRIC_SQL)) throw new Error(`Metric ${m} is not computable`);
      return Prisma.sql`${METRIC_SQL[m as keyof typeof METRIC_SQL]} AS ${alias(m)}`;
    }),
  ];

  const where: Prisma.Sql[] = [Prisma.sql`o."createdAt" >= ${from}`, Prisma.sql`o."createdAt" < ${toExclusive}`];
  const f = def.filters;
  if (f.excludeCancelled) where.push(Prisma.sql`o."status" <> 'CANCELLED'`);
  if (f.paymentMethods.length) where.push(Prisma.sql`o."paymentMethod" = ANY(${f.paymentMethods}::text[])`);
  if (f.utmSources.length) where.push(Prisma.sql`o."utm"->>'utm_source' = ANY(${f.utmSources}::text[])`);
  if (f.collectionSlugs.length) {
    if (collectionJoin) {
      where.push(Prisma.sql`c."slug" = ANY(${f.collectionSlugs}::text[])`);
    } else {
      // EXISTS avoids duplicating rows when a product sits in several matching collections.
      where.push(Prisma.sql`EXISTS (
        SELECT 1 FROM "ProductVariant" pvf
        JOIN "ProductCollection" pcf ON pcf."productId" = pvf."productId"
        JOIN "Collection" cf ON cf."id" = pcf."collectionId"
        WHERE pvf."id" = oi."variantId" AND cf."slug" = ANY(${f.collectionSlugs}::text[]))`);
    }
  }

  const joins = variantJoin
    ? Prisma.sql`LEFT JOIN "ProductVariant" pv ON pv."id" = oi."variantId"
       LEFT JOIN "ProductCollection" pc ON pc."productId" = pv."productId"
       LEFT JOIN "Collection" c ON c."id" = pc."collectionId"`
    : Prisma.empty;

  const groupBy = def.dimensions.length
    ? Prisma.sql`GROUP BY ${Prisma.join(def.dimensions.map((_, i) => Prisma.raw(String(i + 1))))}`
    : Prisma.empty;

  // Date ascending for time series; otherwise biggest first metric.
  const orderBy = def.dimensions.length
    ? def.dimensions[0] === "date"
      ? Prisma.sql`ORDER BY 1 ASC`
      : Prisma.sql`ORDER BY ${Prisma.raw(String(def.dimensions.length + 1))} DESC, 1 ASC`
    : Prisma.empty;

  return Prisma.sql`
    SELECT ${Prisma.join(select)}
    FROM "Order" o
    JOIN "OrderItem" oi ON oi."orderId" = o."id"
    ${joins}
    WHERE ${Prisma.join(where, " AND ")}
    ${groupBy}
    ${orderBy}
    LIMIT ${rowLimit}`;
}

/** Runs a validated definition. Fetches limit+1 rows to detect truncation; 15s statement timeout. */
export async function runReport(def: ReportDefinition, opts: { maxRows?: number } = {}): Promise<ReportResult> {
  const limit = Math.min(def.limit, opts.maxRows ?? def.limit);
  const query = buildQuery(def, limit + 1);

  const raw = await db.$transaction(async (tx) => {
    await tx.$executeRaw`SET LOCAL statement_timeout = 15000`;
    return tx.$queryRaw<Record<string, unknown>[]>(query);
    // Prisma's interactive-transaction default (5s) would abort before the 15s statement timeout.
  }, { timeout: 20_000, maxWait: 5_000 });

  const truncated = raw.length > limit;
  const rows = raw.slice(0, limit).map((r) => {
    const out: Record<string, string | number> = {};
    for (const d of def.dimensions) out[d] = String(r[d] ?? "");
    for (const m of def.metrics) out[m] = Number(r[m] ?? 0);
    return out;
  });

  const columns: ReportColumn[] = [
    ...def.dimensions.map((d) => ({
      key: d,
      label: DIMENSIONS[d].label,
      kind: "dimension" as const,
      format: (d === "date" ? "date" : "text") as ValueFormat,
    })),
    ...def.metrics.map((m) => ({ key: m, label: METRICS[m].label, kind: "metric" as const, format: METRICS[m].format })),
  ];
  return { columns, rows, truncated, definition: def, generatedAt: new Date().toISOString() };
}
