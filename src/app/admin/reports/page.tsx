import Link from "next/link";
import { Suspense } from "react";
import {
  Alert, Button, Card, CardBody, CardHeader, Field, Input, PageHeader, Select,
  Table, TableWrap, TBody, Td, Th, THead, Tr, ButtonLink, buttonClasses,
} from "@/components/ui";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/guard";
import {
  AVAILABLE_METRIC_IDS,
  CHART_TYPES,
  DEFAULT_LIMIT,
  DIMENSIONS,
  DIMENSION_IDS,
  MAX_DIMENSIONS,
  MAX_LIMIT,
  METRICS,
  RANGE_PRESETS,
  isTimeDimension,
  lastDaysRange,
  parseIsoDate,
  type ChartType,
} from "@/lib/reports/catalog";
import { PALETTE, buildChartSvg, sparkline } from "@/lib/reports/chart";
import { formatValue } from "@/lib/reports/format";
import { deleteReport, saveReport } from "@/lib/reports/actions";
import { runReport, type ReportResult } from "@/lib/reports/run";
import { definitionFromParams, parseDefinition, type ReportDefinition } from "@/lib/reports/schema";
import { savedToDefinitionInput } from "@/lib/reports/saved";
import { PRESET_CATEGORIES, REPORT_PRESETS, getPreset, presetToDefinition } from "@/lib/reports/presets";
import { PresetGallery } from "./preset-gallery";
import { aiEnabledFor } from "@/lib/ai/assist";
import { AiReportBox } from "./_components/ai-report-box";
import { AiInsights } from "./_components/ai-insights";
import { ExplainKpi } from "./_components/explain-kpi";
import { NextReports } from "./_components/next-reports";
import { defToQuery } from "./_components/def-query";

// Only these grouping columns may be sent to the model; anything else (e.g. discount codes) is dropped.
const AI_SAFE_DIMENSIONS = new Set(["date", "week", "month", "weekday", "hour", "product", "vendor", "product_type", "order_status", "order_source", "country", "state", "city", "collection", "utm_source", "utm_campaign", "payment_method"]);
const aiColumns = <C extends { key: string; kind: string }>(cols: C[]) => cols.filter((c) => c.kind === "metric" || AI_SAFE_DIMENSIONS.has(c.key));

type SP = Promise<Record<string, string | string[] | undefined>>;

function toParams(sp: Record<string, string | string[] | undefined>) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) for (const x of Array.isArray(v) ? v : v === undefined ? [] : [v]) p.append(k, x);
  return p;
}

function defaultDefinition(): ReportDefinition {
  return presetToDefinition(REPORT_PRESETS[0]);
}

const DAY = 86_400_000;
function previousRange(d: ReportDefinition): { from: string; to: string } | null {
  const f = parseIsoDate(d.dateRange.from);
  const t = parseIsoDate(d.dateRange.to);
  if (!f || !t) return null;
  const days = Math.round((t.getTime() - f.getTime()) / DAY) + 1;
  const pt = new Date(f.getTime() - DAY);
  const pf = new Date(pt.getTime() - (days - 1) * DAY);
  return { from: pf.toISOString().slice(0, 10), to: pt.toISOString().slice(0, 10) };
}

const LOWER_IS_BETTER = new Set(["refunds", "refund_rate", "refunded_orders", "cancelled_orders"]);
const CHART_LABEL: Record<ChartType, string> = { auto: "✨ Auto", area: "🌄 Area", line: "📈 Line", bar: "📊 Bars", hbar: "📶 Ranked", donut: "🍩 Donut" };

const chip =
  "inline-flex cursor-pointer items-center rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-medium text-text transition-colors hover:border-border-strong has-[:checked]:border-accent has-[:checked]:bg-accent has-[:checked]:text-accent-foreground has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring";
const seg = (active: boolean) =>
  `rounded-md px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring ${active ? "bg-accent text-accent-foreground shadow-sm" : "text-muted hover:bg-surface-muted hover:text-text"}`;

async function ReportsView({ searchParams }: { searchParams: SP }) {
  const user = await requirePermission("reports:read");
  const canExport = user.permissions.includes("reports:export");
  const sp = await searchParams;
  const params = toParams(sp);

  const aiOn = await aiEnabledFor("reports").catch(() => false);
  const slimPresets = REPORT_PRESETS.map((p) => ({ id: p.id, name: p.name, description: p.description, icon: p.icon, metrics: p.metrics as string[], dimensions: p.dimensions as string[] }));
  const saved = await db.savedReport.findMany({
    orderBy: { createdAt: "desc" },
    take: 200,
    select: { id: true, name: true, filters: true, metrics: true, dimensions: true, schedule: true, createdAt: true },
  });

  const reportId = params.get("report") ?? params.get("id");
  const presetId = params.get("p");
  const preset = getPreset(presetId);
  const fromForm = params.getAll("metrics").length > 0;
  const current = reportId ? saved.find((s) => s.id === reportId) : undefined;
  const errors: string[] = [];
  if (sp.error) errors.push(String(Array.isArray(sp.error) ? sp.error[0] : sp.error).slice(0, 300));

  let def = defaultDefinition();
  let title = "Custom report";
  let shouldRun = false;
  if (fromForm) {
    const r = definitionFromParams(params);
    if (r.ok) {
      def = r.value;
      shouldRun = true;
      title = current?.name ?? preset?.name ?? "Custom report";
    } else errors.push(r.error);
  } else if (current) {
    const r = parseDefinition(savedToDefinitionInput(current, lastDaysRange));
    if (r.ok) {
      def = r.value;
      shouldRun = true;
      title = current.name;
    } else errors.push(`Saved report is invalid: ${r.error}`);
  } else if (preset) {
    def = presetToDefinition(preset);
    shouldRun = true;
    title = preset.name;
  }

  let result: ReportResult | null = null;
  let totals: Record<string, number> | null = null;
  let prevTotals: Record<string, number> | null = null;
  if (shouldRun) {
    const prev = previousRange(def);
    try {
      const totalDef: ReportDefinition = { ...def, dimensions: [], limit: 1 };
      const [main, tot, pre] = await Promise.all([
        runReport(def),
        runReport(totalDef).catch(() => null),
        prev ? runReport({ ...totalDef, dateRange: prev, preset: null }).catch(() => null) : Promise.resolve(null),
      ]);
      result = main;
      totals = (tot?.rows[0] as Record<string, number> | undefined) ?? null;
      prevTotals = (pre?.rows[0] as Record<string, number> | undefined) ?? null;
    } catch {
      errors.push("The report failed to run (it may have timed out). Narrow the date range or filters.");
    }
  }

  const exportBase = current && !fromForm ? `id=${encodeURIComponent(current.id)}` : defToQuery(def);
  const chartMetric = AVAILABLE_METRIC_IDS.includes(params.get("cm") as never) && def.metrics.includes(params.get("cm") as never) ? (params.get("cm") as string) : def.metrics[0];
  const chartSvg = result ? buildChartSvg(result, chartMetric, def.chart ?? "auto") : null;
  const timeSeriesRows = result && def.dimensions.length === 1 && isTimeDimension(def.dimensions[0]) ? result.rows : null;
  const link = (d: ReportDefinition, extra?: Record<string, string>) => `/admin/reports?${defToQuery(d, extra)}`;
  const hasData = !!result && (result.rows.length > 0 || !!totals);

  return (
    <div>
      <PageHeader
        title="Reports"
        description="Pick a ready-made preset or combine any metrics and groupings. Money is INR; dates are UTC."
        actions={<ButtonLink href="/admin/reports/ai" variant="secondary">✨ AI reports</ButtonLink>}
      />

      {errors.length > 0 && (
        <div className="mb-6 space-y-3">
          {errors.map((e) => (
            <Alert key={e} tone="danger">{e}</Alert>
          ))}
        </div>
      )}

      <AiReportBox enabled={aiOn} presets={slimPresets} />

      {saved.length > 0 && (
        <div className="mb-5 flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium uppercase tracking-wide text-muted">Saved</span>
          {saved.map((s) => (
            <span key={s.id} className={`inline-flex items-center overflow-hidden rounded-full border text-xs ${s.id === current?.id ? "border-accent bg-accent-soft" : "border-border bg-surface"}`}>
              <Link href={`/admin/reports?report=${s.id}`} className="px-3 py-1.5 font-medium text-text hover:text-accent">{s.name}</Link>
              <form action={deleteReport}>
                <input type="hidden" name="id" value={s.id} />
                <button className="px-2 py-1.5 text-muted hover:text-danger focus-visible:outline-2 focus-visible:outline-ring" aria-label={`Delete ${s.name}`}>✕</button>
              </form>
            </span>
          ))}
        </div>
      )}

      {result && (
        <section className="mb-8 space-y-5" aria-label="Report results">
          <div className="rounded-2xl border border-border bg-gradient-to-br from-accent-soft via-surface to-surface p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-xl font-semibold text-text">{title}</h2>
                <p className="mt-0.5 text-sm text-muted">
                  {def.dateRange.from === def.dateRange.to ? def.dateRange.from : `${def.dateRange.from} → ${def.dateRange.to}`}
                  {prevTotals && " · compared with the previous period"}
                </p>
              </div>
              {canExport && (
                <div className="flex flex-wrap gap-2">
                  <a className={buttonClasses("secondary", "sm")} href={`/api/admin/reports/export?format=csv&${exportBase}`}>⬇ CSV</a>
                  <a className={buttonClasses("secondary", "sm")} href={`/api/admin/reports/export?format=print&${exportBase}`} target="_blank" rel="noopener">🖨 Print / PDF</a>
                </div>
              )}
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
              <div className="flex flex-wrap gap-1 rounded-lg bg-surface-muted p-1" aria-label="Date range">
                {RANGE_PRESETS.map((n) => (
                  <Link key={n} href={link({ ...def, dateRange: lastDaysRange(n), preset: n })} className={seg(def.preset === n)}>
                    {n === 1 ? "Today" : n === 365 ? "1y" : `${n}d`}
                  </Link>
                ))}
              </div>
              <div className="flex flex-wrap gap-1 rounded-lg bg-surface-muted p-1" aria-label="Chart type">
                {CHART_TYPES.map((c) => (
                  <Link key={c} href={link({ ...def, chart: c }, params.get("cm") ? { cm: params.get("cm")! } : undefined)} className={seg((def.chart ?? "auto") === c)}>
                    {CHART_LABEL[c]}
                  </Link>
                ))}
              </div>
            </div>
          </div>

          {totals && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {def.metrics.map((m, i) => {
                const v = totals[m] ?? 0;
                const pv = prevTotals?.[m];
                const delta = pv && pv !== 0 ? ((v - pv) / Math.abs(pv)) * 100 : null;
                const good = delta === null ? null : LOWER_IS_BETTER.has(m) ? delta <= 0 : delta >= 0;
                const color = PALETTE[i % PALETTE.length];
                const spark = timeSeriesRows ? sparkline(timeSeriesRows.map((r) => Number(r[m]) || 0), color, `sp${i}`) : "";
                return (
                  <div key={m} className="relative overflow-hidden rounded-xl border border-border bg-surface p-4 shadow-sm">
                    <span className="absolute inset-y-0 left-0 w-1" style={{ background: color }} aria-hidden />
                    <p className="text-xs font-medium uppercase tracking-wide text-muted" title={METRICS[m].description}>{METRICS[m].label}</p>
                    <p className="mt-1 text-2xl font-bold tabular-nums text-text">{formatValue(METRICS[m].format, v)}</p>
                    <p className={`mt-0.5 h-5 text-xs font-medium ${good === null ? "text-muted" : good ? "text-success" : "text-danger"}`}>
                      {delta === null ? (prevTotals ? "No prior data" : "") : `${delta >= 0 ? "▲" : "▼"} ${Math.abs(delta).toFixed(1)}% vs previous`}
                    </p>
                    {spark && <div className="mt-1" dangerouslySetInnerHTML={{ __html: spark }} />}
                    <ExplainKpi
                      enabled={aiOn}
                      label={METRICS[m].label}
                      value={formatValue(METRICS[m].format, v)}
                      previous={pv !== undefined && pv !== null ? formatValue(METRICS[m].format, pv) : null}
                      period={`${def.dateRange.from} to ${def.dateRange.to}`}
                    />
                  </div>
                );
              })}
            </div>
          )}

          {hasData && (
            <AiInsights
              enabled={aiOn}
              title={title}
              columns={aiColumns(result.columns).map((c) => c.label)}
              rows={(result.rows.length ? result.rows : totals ? [totals] : []).slice(0, 60).map((r) => {
                const o: Record<string, string | number | null> = {};
                for (const c of aiColumns(result.columns)) {
                  const x = (r as Record<string, unknown>)[c.key];
                  o[c.label.slice(0, 60)] = typeof x === "number" ? x : typeof x === "string" ? x.slice(0, 200) : null;
                }
                return o;
              })}
            />
          )}

          {chartSvg && (
            <Card>
              <CardHeader
                title="Chart"
                actions={
                  def.metrics.length > 1 ? (
                    <div className="flex flex-wrap gap-1 rounded-lg bg-surface-muted p-1">
                      {def.metrics.map((m) => (
                        <Link key={m} href={link(def, { cm: m })} className={seg(m === chartMetric)}>{METRICS[m].label}</Link>
                      ))}
                    </div>
                  ) : undefined
                }
              />
              <div className="overflow-x-auto p-5 text-text [&>svg]:h-auto [&>svg]:max-w-full" dangerouslySetInnerHTML={{ __html: chartSvg }} />
            </Card>
          )}

          {result.columns.some((c) => c.kind === "dimension") && (
            <div>
              <TableWrap>
                <Table>
                  <THead>
                    <Tr>
                      {result.columns.map((c) => (
                        <Th key={c.key} className={c.kind === "metric" ? "text-right" : ""}>{c.label}</Th>
                      ))}
                    </Tr>
                  </THead>
                  <TBody>
                    {result.rows.map((r, i) => (
                      <Tr key={i}>
                        {result.columns.map((c) => (
                          <Td key={c.key} className={c.kind === "metric" ? "text-right tabular-nums" : ""}>{formatValue(c.format, r[c.key])}</Td>
                        ))}
                      </Tr>
                    ))}
                    {!result.rows.length && (
                      <Tr><Td colSpan={result.columns.length} className="py-8 text-center text-muted">No data for this selection. Try a longer date range.</Td></Tr>
                    )}
                  </TBody>
                </Table>
              </TableWrap>
              {result.truncated && <p className="mt-2 text-xs text-muted">Showing the first {result.rows.length} rows; raise the row limit or narrow filters to see more.</p>}
            </div>
          )}
          {!hasData && <Alert tone="info">No orders in this period yet.</Alert>}
          {hasData && <NextReports presets={slimPresets} metrics={def.metrics} dimensions={def.dimensions} activeId={preset?.id} />}
        </section>
      )}

      <Card className="mb-8">
        <CardHeader
          title={result ? "Try another preset" : "Start from a preset"}
          description={`${REPORT_PRESETS.length} ready-made reports. Click one, then fine-tune it in the builder.`}
        />
        <CardBody>
          <PresetGallery
            presets={REPORT_PRESETS.map((p) => ({ id: p.id, name: p.name, description: p.description, category: p.category, icon: p.icon, chart: p.chart, days: p.days, metrics: p.metrics, dimensions: p.dimensions }))}
            categories={PRESET_CATEGORIES}
            activeId={preset?.id}
          />
        </CardBody>
      </Card>

      <details className="group rounded-xl border border-border bg-surface shadow-sm" open={!result || fromForm}>
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 focus-visible:outline-2 focus-visible:outline-ring">
          <span>
            <span className="block text-base font-semibold text-text">🛠 Build your own report</span>
            <span className="block text-sm text-muted">Mix any metrics with up to {MAX_DIMENSIONS} groupings. Tick chips, press Run.</span>
          </span>
          <span className="text-muted transition-transform group-open:rotate-180" aria-hidden>⌄</span>
        </summary>
        <form method="get" action="/admin/reports" className="space-y-6 border-t border-border p-5 text-sm">
          {current && <input type="hidden" name="id" value={current.id} />}

          <fieldset>
            <legend className="mb-2 font-medium text-text">1 · Date range</legend>
            <div className="flex flex-wrap items-center gap-2">
              <Select name="preset" defaultValue={def.preset ? String(def.preset) : ""} aria-label="Date preset" className="w-auto">
                <option value="">Custom dates</option>
                {RANGE_PRESETS.map((n) => (
                  <option key={n} value={n}>{n === 1 ? "Today" : `Last ${n} days`} (rolling)</option>
                ))}
              </Select>
              <Input type="date" name="from" defaultValue={def.dateRange.from} aria-label="From" className="w-auto" />
              <span className="text-muted">to</span>
              <Input type="date" name="to" defaultValue={def.dateRange.to} aria-label="To" className="w-auto" />
            </div>
            <p className="mt-1.5 text-xs text-muted">A rolling option overrides the custom dates.</p>
          </fieldset>

          <fieldset>
            <legend className="mb-2 font-medium text-text">2 · What to measure <span className="font-normal text-muted">(pick up to 8)</span></legend>
            <div className="flex flex-wrap gap-2">
              {AVAILABLE_METRIC_IDS.map((m) => (
                <label key={m} className={chip} title={METRICS[m].description}>
                  <input type="checkbox" name="metrics" value={m} defaultChecked={def.metrics.includes(m)} className="sr-only" />
                  {METRICS[m].label}
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className="mb-2 font-medium text-text">3 · Break it down by <span className="font-normal text-muted">(up to {MAX_DIMENSIONS}; none gives totals only)</span></legend>
            <div className="flex flex-wrap gap-2">
              {DIMENSION_IDS.map((d) => (
                <label key={d} className={chip} title={DIMENSIONS[d].description}>
                  <input type="checkbox" name="dimensions" value={d} defaultChecked={def.dimensions.includes(d)} className="sr-only" />
                  {DIMENSIONS[d].label}
                </label>
              ))}
            </div>
            <p className="mt-1.5 text-xs text-muted">Tip: time + another grouping (like Day + Traffic source) draws one line per value.</p>
          </fieldset>

          <fieldset>
            <legend className="mb-2 font-medium text-text">4 · Look</legend>
            <div className="flex flex-wrap gap-2">
              {CHART_TYPES.map((c) => (
                <label key={c} className={chip}>
                  <input type="radio" name="chart" value={c} defaultChecked={(def.chart ?? "auto") === c} className="sr-only" />
                  {CHART_LABEL[c]}
                </label>
              ))}
            </div>
          </fieldset>

          <details className="rounded-lg border border-border bg-surface-muted/50 px-4 py-3">
            <summary className="cursor-pointer font-medium text-text">5 · Filters (optional)</summary>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="flex items-center gap-2 sm:col-span-2">
                <input type="checkbox" name="excludeCancelled" defaultChecked={def.filters.excludeCancelled} className="h-4 w-4 accent-[var(--accent)]" />
                Exclude cancelled orders
              </label>
              <Field label="Payment methods (comma separated)" htmlFor="rp-pm">
                <Input id="rp-pm" name="paymentMethods" defaultValue={def.filters.paymentMethods.join(", ")} maxLength={400} placeholder="cod, razorpay" />
              </Field>
              <Field label="Collection slugs (comma separated)" htmlFor="rp-col">
                <Input id="rp-col" name="collectionSlugs" defaultValue={def.filters.collectionSlugs.join(", ")} maxLength={2000} />
              </Field>
              <Field label="UTM sources (comma separated)" htmlFor="rp-utm">
                <Input id="rp-utm" name="utmSources" defaultValue={def.filters.utmSources.join(", ")} maxLength={2000} placeholder="google, instagram" />
              </Field>
              <Field label={`Row limit (max ${MAX_LIMIT})`} htmlFor="rp-limit">
                <Input id="rp-limit" type="number" name="limit" min={1} max={MAX_LIMIT} defaultValue={def.limit || DEFAULT_LIMIT} />
              </Field>
            </div>
          </details>

          <div className="space-y-3 border-t border-border pt-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Save as" htmlFor="rp-name">
                <Input id="rp-name" name="name" defaultValue={current?.name ?? ""} maxLength={100} placeholder="e.g. Monday morning review" />
              </Field>
              <Field label="Schedule note (optional)" htmlFor="rp-sched">
                <Input id="rp-sched" name="schedule" defaultValue={current?.schedule ?? ""} maxLength={64} placeholder="e.g. weekly" />
              </Field>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" variant="primary">▶ Run report</Button>
              <Button type="submit" variant="secondary" formAction={saveReport} formMethod="post">
                {current ? "Update saved report" : "Save report"}
              </Button>
            </div>
            <p className="text-xs text-muted">Scheduling is not built yet: the schedule text is only stored with the report.</p>
          </div>
        </form>
      </details>
    </div>
  );
}

export default function ReportsPage({ searchParams }: { searchParams: SP }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading reports...</p>}>
      <ReportsView searchParams={searchParams} />
    </Suspense>
  );
}
