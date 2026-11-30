import { Prisma } from "@/generated/prisma/client";
import { getActiveIntegration } from "@/lib/integrations/store";
import { ratio } from "./aggregate";
import type { ReportContext } from "./range";
import { PAID, inRange, num, runSql } from "./sql";
import type { TableData } from "./types";

// Whitelisted UTM keys: the key is interpolated as a constant, never from user input.
const UTM_KEYS = { source: "utm_source", medium: "utm_medium", campaign: "utm_campaign" } as const;
export type UtmDimension = keyof typeof UTM_KEYS;

export interface UtmRow {
  key: string;
  orders: number;
  revenue: number;
  aov: number;
  /** Share of all paid revenue in range, 0..1. */
  share: number;
}

export interface UtmData {
  dimension: UtmDimension;
  rows: UtmRow[];
  attributedRevenue: number;
  totalRevenue: number;
  /** Orders without any UTM tags (direct, untagged or offline). */
  untaggedShare: number;
}

export async function loadUtm(ctx: ReportContext, dimension: UtmDimension): Promise<UtmData> {
  const field = UTM_KEYS[dimension];
  if (!field) throw new Error("bad utm dimension");
  const expr = Prisma.raw(`COALESCE(NULLIF(lower(btrim(o."utm"->>'${field}')), ''), '(none)')`);
  const rows = await runSql<{ k: string; orders: unknown; revenue: unknown }>(Prisma.sql`
    SELECT ${expr} AS k, COUNT(*)::int AS orders, COALESCE(SUM(o."totalPaise"), 0)::float8 AS revenue
    FROM "Order" o WHERE ${PAID} AND ${inRange(ctx.current.start, ctx.current.end)}
    GROUP BY 1 ORDER BY 3 DESC LIMIT 50`);
  const totalRevenue = rows.reduce((s, r) => s + num(r.revenue), 0);
  const totalOrders = rows.reduce((s, r) => s + num(r.orders), 0);
  const none = rows.find((r) => r.k === "(none)");
  const out: UtmRow[] = rows
    .filter((r) => r.k !== "(none)")
    .slice(0, 12)
    .map((r) => ({
      key: r.k,
      orders: num(r.orders),
      revenue: num(r.revenue),
      aov: ratio(num(r.revenue), num(r.orders)),
      share: ratio(num(r.revenue), totalRevenue),
    }));
  return {
    dimension,
    rows: out,
    attributedRevenue: totalRevenue - num(none?.revenue),
    totalRevenue,
    untaggedShare: ratio(num(none?.orders), totalOrders),
  };
}

export const utmTable = (d: UtmData): TableData => ({
  headers: [`UTM ${d.dimension}`, "Orders", "Revenue (INR)", "AOV (INR)", "Revenue share %"],
  rows: d.rows.map((r) => [r.key, r.orders, r.revenue / 100, r.aov / 100, Math.round(r.share * 1000) / 10]),
});

export interface MarketingLinks {
  clarity: { url: string } | null;
  ga4: { url: string } | null;
  meta: { url: string } | null;
}

const CLARITY_ID = /^[a-z0-9]{6,20}$/;
const META_ID = /^[0-9]{5,20}$/;
const GA4_ID = /^G-[A-Z0-9]{6,12}$/;

async function settingsOf(category: "ANALYTICS" | "ADS", provider: string): Promise<Record<string, unknown> | null> {
  try {
    // Only the non-secret `settings` are read; decrypted credentials are never touched or returned.
    const i = await getActiveIntegration(category, provider);
    return i ? i.settings : null;
  } catch {
    return null;
  }
}

/** Deep links shown only when the matching integration is active and its public id is well-formed. */
export async function loadMarketingLinks(): Promise<MarketingLinks> {
  const [c, g, m] = await Promise.all([settingsOf("ANALYTICS", "clarity"), settingsOf("ADS", "ga4"), settingsOf("ADS", "meta")]);
  const cid = typeof c?.project_id === "string" && CLARITY_ID.test(c.project_id) ? c.project_id : null;
  const gid = typeof g?.measurement_id === "string" && GA4_ID.test(g.measurement_id) ? g.measurement_id : null;
  const mid = typeof m?.pixel_id === "string" && META_ID.test(m.pixel_id) ? m.pixel_id : null;
  return {
    clarity: cid ? { url: `https://clarity.microsoft.com/projects/view/${encodeURIComponent(cid)}/dashboard` } : null,
    // The GA4 UI is addressed by numeric property id (not the G- measurement id), so link to the picker.
    ga4: gid ? { url: "https://analytics.google.com/analytics/web/" } : null,
    meta: mid ? { url: `https://business.facebook.com/events_manager2/list/pixel/${encodeURIComponent(mid)}/overview` } : null,
  };
}
