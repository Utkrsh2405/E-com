import Link from "next/link";
import { Suspense } from "react";
import {
  Alert, Button, Card, CardBody, CardHeader, Checkbox, Field, Input, PageHeader, Select,
  Table, TableWrap, TBody, Td, Th, THead, Tr, ButtonLink, buttonClasses,
} from "@/components/ui";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/guard";
import {
  AVAILABLE_METRIC_IDS,
  DEFAULT_LIMIT,
  DIMENSIONS,
  DIMENSION_IDS,
  MAX_DIMENSIONS,
  MAX_LIMIT,
  MAX_RANGE_DAYS,
  METRICS,
  METRIC_IDS,
  RANGE_PRESETS,
  lastDaysRange,
  type MetricDef,
} from "@/lib/reports/catalog";
import { buildChartSvg } from "@/lib/reports/chart";
import { formatValue } from "@/lib/reports/format";
import { deleteReport, saveReport } from "@/lib/reports/actions";
import { runReport, type ReportResult } from "@/lib/reports/run";
import { definitionFromParams, parseDefinition, type ReportDefinition } from "@/lib/reports/schema";
import { savedToDefinitionInput } from "@/lib/reports/saved";

type SP = Promise<Record<string, string | string[] | undefined>>;

function toParams(sp: Record<string, string | string[] | undefined>) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) for (const x of Array.isArray(v) ? v : v === undefined ? [] : [v]) p.append(k, x);
  return p;
}

function defToQuery(d: ReportDefinition): string {
  const p = new URLSearchParams();
  if (d.preset) p.set("preset", String(d.preset));
  p.set("from", d.dateRange.from);
  p.set("to", d.dateRange.to);
  d.metrics.forEach((m) => p.append("metrics", m));
  d.dimensions.forEach((m) => p.append("dimensions", m));
  if (d.filters.excludeCancelled) p.set("excludeCancelled", "on");
  if (d.filters.paymentMethods.length) p.set("paymentMethods", d.filters.paymentMethods.join(","));
  if (d.filters.collectionSlugs.length) p.set("collectionSlugs", d.filters.collectionSlugs.join(","));
  if (d.filters.utmSources.length) p.set("utmSources", d.filters.utmSources.join(","));
  p.set("limit", String(d.limit));
  return p.toString();
}

function defaultDefinition(): ReportDefinition {
  return {
    dateRange: lastDaysRange(30),
    metrics: ["gross_sales", "net_sales", "orders"],
    dimensions: ["date"],
    filters: { excludeCancelled: true, paymentMethods: [], collectionSlugs: [], utmSources: [] },
    limit: DEFAULT_LIMIT,
    preset: 30,
  };
}

async function ReportsView({ searchParams }: { searchParams: SP }) {
  const user = await requirePermission("reports:read");
  const canExport = user.permissions.includes("reports:export");
  const sp = await searchParams;
  const params = toParams(sp);

  const saved = await db.savedReport.findMany({
    orderBy: { createdAt: "desc" },
    take: 200,
    select: { id: true, name: true, filters: true, metrics: true, dimensions: true, schedule: true, createdAt: true },
  });

  const reportId = params.get("report") ?? params.get("id");
  const fromForm = params.getAll("metrics").length > 0;
  const current = reportId ? saved.find((s) => s.id === reportId) : undefined;
  const errors: string[] = [];
  if (sp.error) errors.push(String(Array.isArray(sp.error) ? sp.error[0] : sp.error).slice(0, 300));

  let def = defaultDefinition();
  let shouldRun = false;
  if (current && !fromForm) {
    const r = parseDefinition(savedToDefinitionInput(current, lastDaysRange));
    if (r.ok) {
      def = r.value;
      shouldRun = true;
    } else errors.push(`Saved report is invalid: ${r.error}`);
  } else if (fromForm) {
    const r = definitionFromParams(params);
    if (r.ok) {
      def = r.value;
      shouldRun = true;
    } else errors.push(r.error);
  }

  let result: ReportResult | null = null;
  if (shouldRun) {
    try {
      result = await runReport(def);
    } catch {
      errors.push("The report failed to run (it may have timed out). Narrow the date range or filters.");
    }
  }

  const query = defToQuery(def);
  const exportBase = current && !fromForm ? `id=${encodeURIComponent(current.id)}` : query;
  const chartSvg = result ? buildChartSvg(result, def.metrics[0]) : null;
  const unavailable = METRIC_IDS.filter((m) => !METRICS[m].available);

  return (
    <div>
      <PageHeader
        title="Reports"
        description="Custom report builder. Figures come from orders in the database (money in INR; dates are UTC). Export as CSV or a print view (use your browser's Print > Save as PDF). XLSX is not supported."
        actions={<ButtonLink href="/admin/reports/ai" variant="secondary">AI reports</ButtonLink>}
      />

      {errors.length > 0 && (
        <div className="mb-6 space-y-3">
          {errors.map((e) => (
            <Alert key={e} tone="danger">{e}</Alert>
          ))}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[18rem_1fr]">
        <aside className="min-w-0">
          <Card>
            <CardHeader title="Saved reports" />
            <CardBody className="text-sm">
              {saved.length === 0 && <p className="text-muted">None yet.</p>}
              <ul className="space-y-1">
                {saved.map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-2">
                    <Link
                      href={`/admin/reports?report=${s.id}`}
                      className={`min-w-0 truncate rounded px-1 hover:underline ${s.id === current?.id ? "font-semibold text-accent" : "text-text"}`}
                    >
                      {s.name}
                    </Link>
                    <form action={deleteReport}>
                      <input type="hidden" name="id" value={s.id} />
                      <button
                        className="rounded px-1 text-xs text-danger hover:underline focus-visible:outline-2 focus-visible:outline-ring"
                        aria-label={`Delete ${s.name}`}
                      >
                        Delete
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
              {current?.schedule && (
                <p className="mt-3 text-xs text-muted">
                  Schedule note: &quot;{current.schedule}&quot; (stored only; the scheduled-delivery runner is not built yet, so
                  nothing is sent automatically).
                </p>
              )}
            </CardBody>
          </Card>
        </aside>

        <section className="min-w-0 space-y-6">
          <Card>
            <CardHeader title="Report builder" description="Choose a date range, metrics and grouping." />
            <CardBody>
              <form method="get" action="/admin/reports" className="space-y-6 text-sm">
                {current && <input type="hidden" name="id" value={current.id} />}
                <fieldset>
                  <legend className="mb-2 font-medium text-text">Date range (max {MAX_RANGE_DAYS} days)</legend>
                  <div className="flex flex-wrap items-center gap-2">
                    <Select name="preset" defaultValue={def.preset ? String(def.preset) : ""} aria-label="Preset" className="w-auto">
                      <option value="">Custom dates</option>
                      {RANGE_PRESETS.map((n) => (
                        <option key={n} value={n}>Last {n} days (rolling)</option>
                      ))}
                    </Select>
                    <Input type="date" name="from" defaultValue={def.dateRange.from} aria-label="From" className="w-auto" />
                    <span className="text-muted">to</span>
                    <Input type="date" name="to" defaultValue={def.dateRange.to} aria-label="To" className="w-auto" />
                  </div>
                  <p className="mt-1.5 text-xs text-muted">A rolling preset overrides the custom dates.</p>
                </fieldset>

                <fieldset>
                  <legend className="mb-2 font-medium text-text">Metrics</legend>
                  <div className="grid gap-x-4 gap-y-2 sm:grid-cols-2 xl:grid-cols-3">
                    {AVAILABLE_METRIC_IDS.map((m) => (
                      <span key={m} title={METRICS[m].description}>
                        <Checkbox name="metrics" value={m} defaultChecked={def.metrics.includes(m)} label={METRICS[m].label} />
                      </span>
                    ))}
                  </div>
                  <ul className="mt-3 space-y-1 text-xs text-muted">
                    {unavailable.map((m) => (
                      <li key={m} className="flex items-center gap-2">
                        <input type="checkbox" disabled aria-label={METRICS[m].label} className="opacity-50" />
                        <span>{METRICS[m].label}: {(METRICS[m] as MetricDef).unavailableReason}</span>
                      </li>
                    ))}
                  </ul>
                </fieldset>

                <fieldset>
                  <legend className="mb-2 font-medium text-text">Group by (up to {MAX_DIMENSIONS})</legend>
                  <div className="grid gap-x-4 gap-y-2 sm:grid-cols-2 xl:grid-cols-3">
                    {DIMENSION_IDS.map((d) => (
                      <span key={d} title={DIMENSIONS[d].description}>
                        <Checkbox name="dimensions" value={d} defaultChecked={def.dimensions.includes(d)} label={DIMENSIONS[d].label} />
                      </span>
                    ))}
                  </div>
                </fieldset>

                <fieldset className="grid gap-4 sm:grid-cols-2">
                  <legend className="mb-2 font-medium text-text">Filters</legend>
                  <div className="sm:col-span-2">
                    <Checkbox name="excludeCancelled" defaultChecked={def.filters.excludeCancelled} label="Exclude cancelled orders" />
                  </div>
                  <Field label="Payment methods (comma separated)" htmlFor="rp-pm">
                    <Input id="rp-pm" name="paymentMethods" defaultValue={def.filters.paymentMethods.join(", ")} maxLength={400} />
                  </Field>
                  <Field label="Collection slugs (comma separated)" htmlFor="rp-col">
                    <Input id="rp-col" name="collectionSlugs" defaultValue={def.filters.collectionSlugs.join(", ")} maxLength={2000} />
                  </Field>
                  <Field label="UTM sources (comma separated)" htmlFor="rp-utm">
                    <Input id="rp-utm" name="utmSources" defaultValue={def.filters.utmSources.join(", ")} maxLength={2000} />
                  </Field>
                  <Field label={`Row limit (max ${MAX_LIMIT})`} htmlFor="rp-limit">
                    <Input id="rp-limit" type="number" name="limit" min={1} max={MAX_LIMIT} defaultValue={def.limit} />
                  </Field>
                </fieldset>

                <div className="space-y-3 border-t border-border pt-5">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Save as" htmlFor="rp-name">
                      <Input id="rp-name" name="name" defaultValue={current?.name ?? ""} maxLength={100} placeholder="Report name" />
                    </Field>
                    <Field label="Schedule note (optional)" htmlFor="rp-sched">
                      <Input id="rp-sched" name="schedule" defaultValue={current?.schedule ?? ""} maxLength={64} placeholder="e.g. weekly" />
                    </Field>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <Button type="submit" variant="primary">Run report</Button>
                    <Button type="submit" variant="secondary" formAction={saveReport} formMethod="post">
                      {current ? "Update saved report" : "Save report"}
                    </Button>
                  </div>
                  <p className="text-xs text-muted">Scheduling is not built: the schedule text is only stored with the report.</p>
                </div>
              </form>
            </CardBody>
          </Card>

          {result && (
            <>
              <Card>
                <CardHeader
                  title={current?.name ?? "Results"}
                  description={`${def.dateRange.from} to ${def.dateRange.to}`}
                  actions={
                    canExport ? (
                      <>
                        <a className={buttonClasses("secondary", "sm")} href={`/api/admin/reports/export?format=csv&${exportBase}`}>
                          Download CSV
                        </a>
                        <a
                          className={buttonClasses("secondary", "sm")}
                          href={`/api/admin/reports/export?format=print&${exportBase}`}
                          target="_blank"
                          rel="noopener"
                        >
                          Print / PDF view
                        </a>
                      </>
                    ) : undefined
                  }
                />
                {chartSvg && (
                  <div className="overflow-x-auto p-5 [&>svg]:h-auto [&>svg]:max-w-full" dangerouslySetInnerHTML={{ __html: chartSvg }} />
                )}
              </Card>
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
                            <Td key={c.key} className={c.kind === "metric" ? "text-right tabular-nums" : ""}>
                              {formatValue(c.format, r[c.key])}
                            </Td>
                          ))}
                        </Tr>
                      ))}
                      {!result.rows.length && (
                        <Tr><Td colSpan={result.columns.length} className="py-8 text-center text-muted">No data for this selection.</Td></Tr>
                      )}
                    </TBody>
                  </Table>
                </TableWrap>
                {result.truncated && (
                  <p className="mt-2 text-xs text-muted">Showing the first {result.rows.length} rows; raise the row limit or narrow filters to see more.</p>
                )}
                <ul className="mt-3 space-y-0.5 text-xs text-muted">
                  {def.metrics.map((m) => (
                    <li key={m}>{METRICS[m].label}: {METRICS[m].description}</li>
                  ))}
                </ul>
              </div>
            </>
          )}
        </section>
      </div>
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
