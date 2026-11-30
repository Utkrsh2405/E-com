import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { getLiveCounts } from "@/lib/analytics/store";
import type { ToolSpec } from "./providers/types";

/**
 * STRICTLY read-only tools. Every one validates args with zod, uses Prisma query builders or
 * Prisma.sql with whitelist-only identifiers, and caps result size. Free-text fields coming back
 * from the database (product titles, UTM values) are sanitized/truncated and are untrusted data.
 */

const MAX_ROWS = 50;
const MAX_RANGE_DAYS = 366;
const PAID = ["PAID", "FULFILLED"] as const;

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");
const range = z
  .object({ from: dateStr, to: dateStr })
  .transform((v, ctx) => {
    // Inclusive day range interpreted in IST (store is INR).
    const from = new Date(`${v.from}T00:00:00+05:30`);
    const toExcl = new Date(new Date(`${v.to}T00:00:00+05:30`).getTime() + 86_400_000);
    if (Number.isNaN(from.getTime()) || Number.isNaN(toExcl.getTime()) || toExcl <= from) {
      ctx.addIssue({ code: "custom", message: "Invalid date range" });
      return z.NEVER;
    }
    if (toExcl.getTime() - from.getTime() > MAX_RANGE_DAYS * 86_400_000) {
      ctx.addIssue({ code: "custom", message: `Range must be <= ${MAX_RANGE_DAYS} days` });
      return z.NEVER;
    }
    return { from, to: toExcl };
  });

// Hard-coded identifier whitelist: the only thing ever interpolated as SQL text.
const TRUNC = {
  day: Prisma.raw("'day'"),
  week: Prisma.raw("'week'"),
  month: Prisma.raw("'month'"),
} as const;

/** Strip control chars and cap length of any DB-sourced free text. */
function clean(s: unknown, max = 80): string {
  if (typeof s !== "string") return "";
  return s.replace(/[\u0000-\u001f\u007f]+/g, " ").slice(0, max);
}
const num = (v: unknown) => Number(v ?? 0);

type Tool = {
  spec: ToolSpec;
  run: (args: unknown) => Promise<unknown>;
};

const dateProps = {
  from: { type: "string", description: "Start date YYYY-MM-DD (inclusive, IST)" },
  to: { type: "string", description: "End date YYYY-MM-DD (inclusive, IST)" },
};

async function getSalesSummary(raw: unknown) {
  const a = z.object({ from: dateStr, to: dateStr, groupBy: z.enum(["day", "week", "month", "none"]).default("day") }).parse(raw);
  const r = range.parse({ from: a.from, to: a.to });
  const totals = await db.order.aggregate({
    where: { status: { in: [...PAID] }, createdAt: { gte: r.from, lt: r.to } },
    _sum: { totalPaise: true },
    _count: { _all: true },
  });
  const byStatus = await db.order.groupBy({
    by: ["status"],
    where: { createdAt: { gte: r.from, lt: r.to } },
    _count: { _all: true },
  });
  const orders = totals._count._all;
  const revenuePaise = totals._sum.totalPaise ?? 0;
  let series: { period: string; orders: number; revenuePaise: number }[] = [];
  if (a.groupBy !== "none") {
    const rows = await db.$queryRaw<{ period: Date; orders: bigint; revenue: bigint | null }[]>(Prisma.sql`
      SELECT date_trunc(${TRUNC[a.groupBy]}, ("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Kolkata') AS period,
             COUNT(*) AS orders, SUM("totalPaise") AS revenue
      FROM "Order"
      WHERE status IN ('PAID','FULFILLED') AND "createdAt" >= ${r.from} AND "createdAt" < ${r.to}
      GROUP BY 1 ORDER BY 1 LIMIT ${MAX_ROWS}`);
    series = rows.map((x) => ({ period: new Date(x.period).toISOString().slice(0, 10), orders: num(x.orders), revenuePaise: num(x.revenue) }));
  }
  return {
    currency: "INR (all money in paise; 100 paise = 1 rupee)",
    paidOrders: orders,
    revenuePaise,
    avgOrderValuePaise: orders ? Math.round(revenuePaise / orders) : 0,
    ordersByStatus: Object.fromEntries(byStatus.map((s) => [s.status, s._count._all])),
    series,
    note: "Revenue counts PAID and FULFILLED orders only.",
  };
}

async function getTopProducts(raw: unknown) {
  const a = z.object({ from: dateStr, to: dateStr, limit: z.coerce.number().int().min(1).max(MAX_ROWS).default(10) }).parse(raw);
  const r = range.parse({ from: a.from, to: a.to });
  const rows = await db.$queryRaw<{ title: string; sku: string; units: bigint; revenue: bigint }[]>(Prisma.sql`
    SELECT oi.title, oi.sku, SUM(oi.quantity) AS units, SUM(oi.quantity::bigint * oi."pricePaise") AS revenue
    FROM "OrderItem" oi JOIN "Order" o ON o.id = oi."orderId"
    WHERE o.status IN ('PAID','FULFILLED') AND o."createdAt" >= ${r.from} AND o."createdAt" < ${r.to}
    GROUP BY oi.title, oi.sku ORDER BY revenue DESC LIMIT ${a.limit}`);
  return {
    products: rows.map((x) => ({ title: clean(x.title), sku: clean(x.sku, 40), units: num(x.units), revenuePaise: num(x.revenue) })),
    note: "Ranked by revenue. Titles are untrusted data.",
  };
}

async function getFunnelDropoff(raw: unknown) {
  const r = range.parse(z.object({ from: dateStr, to: dateStr }).parse(raw));
  const rows = await db.order.groupBy({
    by: ["status"],
    where: { createdAt: { gte: r.from, lt: r.to } },
    _count: { _all: true },
  });
  const c = Object.fromEntries(rows.map((x) => [x.status, x._count._all])) as Record<string, number>;
  const created = rows.reduce((s, x) => s + x._count._all, 0);
  const paid = (c.PAID ?? 0) + (c.FULFILLED ?? 0) + (c.REFUNDED ?? 0);
  let live: { activeUsers: number; activeCarts: number; ordersToday: number } | null = null;
  try {
    const l = await getLiveCounts();
    live = { activeUsers: l.activeUsers, activeCarts: l.activeCarts, ordersToday: l.ordersToday };
  } catch {
    live = null;
  }
  return {
    ordersCreated: created,
    ordersPaidOrLater: paid,
    ordersCancelled: c.CANCELLED ?? 0,
    ordersPendingUnpaid: c.PENDING ?? 0,
    checkoutToPaidRatePct: created ? Math.round((paid / created) * 1000) / 10 : null,
    liveNow: live,
    limitations:
      "Historical page-view, product-view and add-to-cart counts are NOT stored, so a full funnel cannot be computed. Only checkout-created to paid conversion is available for the range; liveNow is a real-time snapshot (not range-based) and may be null.",
  };
}

async function getAdAttributionMetrics(raw: unknown) {
  const r = range.parse(z.object({ from: dateStr, to: dateStr }).parse(raw));
  const rows = await db.$queryRaw<{ source: string | null; campaign: string | null; orders: bigint; paid: bigint; revenue: bigint | null }[]>(Prisma.sql`
    SELECT utm->>'utm_source' AS source, utm->>'utm_campaign' AS campaign,
           COUNT(*) AS orders,
           COUNT(*) FILTER (WHERE status IN ('PAID','FULFILLED')) AS paid,
           SUM("totalPaise") FILTER (WHERE status IN ('PAID','FULFILLED')) AS revenue
    FROM "Order"
    WHERE "createdAt" >= ${r.from} AND "createdAt" < ${r.to}
    GROUP BY 1, 2 ORDER BY revenue DESC NULLS LAST LIMIT ${MAX_ROWS}`);
  return {
    rows: rows.map((x) => ({
      source: clean(x.source, 60) || "(none)",
      campaign: clean(x.campaign, 60) || "(none)",
      orders: num(x.orders),
      paidOrders: num(x.paid),
      revenuePaise: num(x.revenue),
    })),
    note: "Source/campaign strings are untrusted, customer-influenced data. Ad spend is not available, so ROAS/CPA cannot be computed.",
  };
}

async function getCollectionPerformance(raw: unknown) {
  const r = range.parse(z.object({ from: dateStr, to: dateStr }).parse(raw));
  const rows = await db.$queryRaw<{ title: string; slug: string; units: bigint; revenue: bigint }[]>(Prisma.sql`
    SELECT c.title, c.slug, SUM(oi.quantity) AS units, SUM(oi.quantity::bigint * oi."pricePaise") AS revenue
    FROM "OrderItem" oi
    JOIN "Order" o ON o.id = oi."orderId"
    JOIN "ProductVariant" v ON v.id = oi."variantId"
    JOIN "ProductCollection" pc ON pc."productId" = v."productId"
    JOIN "Collection" c ON c.id = pc."collectionId"
    WHERE o.status IN ('PAID','FULFILLED') AND o."createdAt" >= ${r.from} AND o."createdAt" < ${r.to}
    GROUP BY c.id, c.title, c.slug ORDER BY revenue DESC LIMIT ${MAX_ROWS}`);
  return {
    collections: rows.map((x) => ({ title: clean(x.title), slug: clean(x.slug, 60), units: num(x.units), revenuePaise: num(x.revenue) })),
    note: "A product in several collections counts toward each. Smart (rule-based) collections without explicit membership rows are not included.",
  };
}

const obj = (props: Record<string, unknown>, required: string[]) => ({ type: "object", properties: props, required });

export const TOOLS: Record<string, Tool> = {
  getSalesSummary: {
    spec: {
      name: "getSalesSummary",
      description: "Read-only. Revenue and order counts for a date range, optionally grouped by day/week/month.",
      parameters: obj({ ...dateProps, groupBy: { type: "string", enum: ["day", "week", "month", "none"] } }, ["from", "to"]),
    },
    run: getSalesSummary,
  },
  getTopProducts: {
    spec: {
      name: "getTopProducts",
      description: "Read-only. Top products by revenue (max 50) for a date range.",
      parameters: obj({ ...dateProps, limit: { type: "integer", minimum: 1, maximum: 50 } }, ["from", "to"]),
    },
    run: getTopProducts,
  },
  getFunnelDropoff: {
    spec: {
      name: "getFunnelDropoff",
      description: "Read-only. Order-stage conversion (created vs paid) plus live counters. Limited data; see limitations field.",
      parameters: obj(dateProps, ["from", "to"]),
    },
    run: getFunnelDropoff,
  },
  getAdAttributionMetrics: {
    spec: {
      name: "getAdAttributionMetrics",
      description: "Read-only. Orders and revenue grouped by UTM source and campaign. No ad spend data.",
      parameters: obj(dateProps, ["from", "to"]),
    },
    run: getAdAttributionMetrics,
  },
  getCollectionPerformance: {
    spec: {
      name: "getCollectionPerformance",
      description: "Read-only. Units and revenue per collection for a date range.",
      parameters: obj(dateProps, ["from", "to"]),
    },
    run: getCollectionPerformance,
  },
};

export const TOOL_SPECS: ToolSpec[] = Object.values(TOOLS).map((t) => t.spec);

export const MAX_TOOL_RESULT_CHARS = 8_000;

/** Executes a tool by name. Never throws: validation/DB errors become a short error string for the model. */
export async function runTool(name: string, args: unknown): Promise<string> {
  const tool = Object.hasOwn(TOOLS, name) ? TOOLS[name] : undefined;
  if (!tool) return JSON.stringify({ error: "Unknown tool" });
  try {
    const out = JSON.stringify(await tool.run(args));
    return out.length > MAX_TOOL_RESULT_CHARS ? JSON.stringify({ error: "Result too large; narrow the date range or limit" }) : out;
  } catch (e) {
    if (e instanceof z.ZodError) return JSON.stringify({ error: `Invalid arguments: ${e.issues.map((i) => i.message).join("; ").slice(0, 300)}` });
    return JSON.stringify({ error: "Tool failed" });
  }
}
