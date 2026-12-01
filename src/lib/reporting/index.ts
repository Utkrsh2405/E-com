import { cache } from "react";
import {
  cohortTable,
  loadCohorts,
  loadNewReturning,
  loadRepeat,
  loadTopCustomers,
  newReturningTable,
  repeatTable,
  topCustomersTable,
} from "./customers";
import { geoTable, loadCities, loadStates } from "./geo";
import { heatmapTable, loadHeatmap } from "./heatmap";
import { loadLatestOrders, loadLiveCounters, loadTodayVsYesterday, todayVsYesterdayTable } from "./live";
import { loadMarketingLinks, loadUtm, utmTable } from "./marketing";
import { loadPaymentMix, loadStatusMix, shareTable } from "./mix";
import {
  loadCollections,
  loadLowStock,
  loadTopProducts,
  loadVariants,
  lowStockTable,
  productsTable,
} from "./products";
import { buildContext, dashboardParamsSchema, type DashboardParams, type ReportContext } from "./range";
import { loadTimeseries, timeseriesTable } from "./series";
import type { TableData } from "./types";

type Def<T> = { load: (ctx: ReportContext) => Promise<T>; table?: (d: T) => TableData; file: string };
const def = <T>(d: Def<T>): Def<T> => d;

/** One typed module per widget. `table` enables CSV export. */
export const WIDGETS = {
  timeseries: def({ load: loadTimeseries, table: timeseriesTable, file: "sales-timeseries" }),
  heatmap: def({ load: loadHeatmap, table: heatmapTable, file: "orders-by-hour" }),
  todayVsYesterday: def({ load: () => loadTodayVsYesterday(), table: todayVsYesterdayTable, file: "today-vs-yesterday" }),
  statusMix: def({ load: loadStatusMix, table: shareTable("Status"), file: "order-status" }),
  paymentMix: def({ load: loadPaymentMix, table: shareTable("Payment method"), file: "payment-methods" }),
  newReturning: def({ load: loadNewReturning, table: newReturningTable, file: "new-vs-returning" }),
  cohorts: def({ load: () => loadCohorts(), table: cohortTable, file: "cohort-retention" }),
  topCustomers: def({ load: () => loadTopCustomers(), table: topCustomersTable, file: "top-customers" }),
  repeat: def({ load: loadRepeat, table: repeatTable, file: "repeat-rate" }),
  topProducts: def({ load: loadTopProducts, table: productsTable("Product"), file: "top-products" }),
  variants: def({ load: loadVariants, table: productsTable("Variant"), file: "variants" }),
  collections: def({ load: loadCollections, table: productsTable("Collection"), file: "collections" }),
  lowStock: def({ load: () => loadLowStock(), table: lowStockTable, file: "low-stock" }),
  states: def({ load: loadStates, table: geoTable("State"), file: "revenue-by-state" }),
  cities: def({ load: loadCities, table: geoTable("City"), file: "revenue-by-city" }),
  utmSource: def({ load: (c) => loadUtm(c, "source"), table: utmTable, file: "utm-source" }),
  utmMedium: def({ load: (c) => loadUtm(c, "medium"), table: utmTable, file: "utm-medium" }),
  utmCampaign: def({ load: (c) => loadUtm(c, "campaign"), table: utmTable, file: "utm-campaign" }),
  latestOrders: def({ load: () => loadLatestOrders(10), file: "latest-orders" }),
  liveCounters: def({ load: () => loadLiveCounters(), file: "live-counters" }),
  marketingLinks: def({ load: () => loadMarketingLinks(), file: "marketing-links" }),
} as const;

export type WidgetId = keyof typeof WIDGETS;
export const WIDGET_IDS = Object.keys(WIDGETS) as WidgetId[];
export type WidgetData<K extends WidgetId> = Awaited<ReturnType<(typeof WIDGETS)[K]["load"]>>;
export const isWidgetId = (s: string): s is WidgetId => Object.prototype.hasOwnProperty.call(WIDGETS, s);

export function ctxKey(ctx: ReportContext): string {
  return [ctx.current.from, ctx.current.to, ctx.compareMode, ctx.granularity].join("|");
}

// Per-request memoisation: several cards (KPIs, area chart, AOV trend) share one time-series query.
const memo = cache((id: WidgetId, key: string, ctx: ReportContext) => (WIDGETS[id].load as (c: ReportContext) => Promise<unknown>)(ctx));
void ctxKey;

export function getWidget<K extends WidgetId>(id: K, ctx: ReportContext): Promise<WidgetData<K>> {
  return memo(id, ctxKey(ctx), ctx) as Promise<WidgetData<K>>;
}

export type WidgetResult<T> = { ok: true; data: T } | { ok: false; error: string };

/** Validated entry point: loads the requested widgets (default all date-driven ones); each fails independently. */
export async function getDashboardData<K extends WidgetId>(
  params: DashboardParams,
  widgets: readonly K[] = WIDGET_IDS as unknown as readonly K[],
): Promise<{ ctx: ReportContext; results: { [P in K]: WidgetResult<WidgetData<P>> } }> {
  const parsed = dashboardParamsSchema.parse(params);
  const ctx = buildContext(parsed);
  const entries = await Promise.all(
    widgets.map(async (id) => {
      try {
        return [id, { ok: true, data: await getWidget(id, ctx) }] as const;
      } catch (e) {
        console.error(`[reporting] widget ${id} failed`, e instanceof Error ? e.message : e);
        return [id, { ok: false, error: "This widget could not be loaded." }] as const;
      }
    }),
  );
  return { ctx, results: Object.fromEntries(entries) as { [P in K]: WidgetResult<WidgetData<P>> } };
}

export function widgetTable(id: WidgetId, data: unknown): TableData | null {
  const t = WIDGETS[id].table as ((d: unknown) => TableData) | undefined;
  return t ? t(data) : null;
}
