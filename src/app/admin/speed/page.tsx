import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LineChart } from "@/components/charts";
import { Alert, Badge, Card, CardBody, CardHeader, EmptyState, PageHeader, SegmentedControl, StatCard, Table, TableWrap, TBody, Td, Th, THead, Tr, type BadgeTone } from "@/components/ui";
import { requirePermission } from "@/lib/guard";
import { getApiStats, getDbLatency, getTrend, getVitals, type VitalRow } from "@/lib/speed/queries";
import { getSeoHealth, type SeoCheck } from "@/lib/speed/seo-health";
import { formatMs, formatVital, parseRange, rateVital, VITAL_NAMES, VITALS, type Rating, type RangeKey, type VitalName } from "@/lib/speed/thresholds";
import { PageSpeedForm } from "./pagespeed-form";

export const metadata = { title: "Store speed" };

type SP = Promise<Record<string, string | string[] | undefined>>;

const RATING: Record<Rating, { tone: BadgeTone; label: string }> = {
  good: { tone: "success", label: "Good" },
  "needs-work": { tone: "warning", label: "Needs work" },
  poor: { tone: "danger", label: "Poor" },
};
const SEO_TONE: Record<SeoCheck["status"], { tone: BadgeTone; label: string }> = {
  pass: { tone: "success", label: "Pass" },
  warn: { tone: "warning", label: "Improve" },
  fail: { tone: "danger", label: "Fix" },
};
const RANGE_LABEL: Record<RangeKey, string> = { "24h": "24 hours", "7d": "7 days", "30d": "30 days" };

function Failed({ what }: { what: string }) {
  return <Alert tone="danger">Could not load {what}. Reload the page; if it keeps failing, check that the database migrations have been applied.</Alert>;
}

function RatingBadge({ name, value }: { name: VitalName; value: number }) {
  const r = RATING[rateVital(name, value)];
  return <Badge tone={r.tone}>{r.label}</Badge>;
}

function VitalCell({ name, row }: { name: VitalName; row?: VitalRow }) {
  if (!row) return <Td><span className="text-muted">No data</span></Td>;
  return (
    <Td>
      <span className="flex flex-wrap items-center gap-2">
        <span className="font-semibold tabular-nums">{formatVital(name, row.p75)}</span>
        <RatingBadge name={name} value={row.p75} />
      </span>
      <span className="text-xs text-muted">{row.samples} sample{row.samples === 1 ? "" : "s"}</span>
    </Td>
  );
}

async function Vitals({ range }: { range: RangeKey }) {
  const data = await getVitals(range).catch(() => null);
  if (!data) return <Failed what="visitor speed data" />;
  const find = (name: VitalName, device: string) => data.rows.find((r) => r.name === name && r.device === device);
  return (
    <>
      <Card>
        <CardHeader title="What visitors experience" description="75th percentile: 3 out of 4 visits were at least this fast." />
        {data.rows.length === 0 ? (
          <CardBody>
            <EmptyState title="No visitor data yet" description="Measurements appear after real visitors browse your store. Visitors who send Do Not Track are not measured." />
          </CardBody>
        ) : (
          <TableWrap>
            <Table>
              <THead><Tr><Th>Measure</Th><Th>Mobile</Th><Th>Desktop</Th></Tr></THead>
              <TBody>
                {VITAL_NAMES.map((n) => (
                  <Tr key={n}>
                    <Td className="max-w-md">
                      <span className="font-medium text-text">{n}</span> <span className="text-muted">{VITALS[n].label}</span>
                      <p className="mt-0.5 text-xs text-muted">{VITALS[n].help} Good is {formatVital(n, VITALS[n].good)} or less.</p>
                    </Td>
                    <VitalCell name={n} row={find(n, "mobile")} />
                    <VitalCell name={n} row={find(n, "desktop")} />
                  </Tr>
                ))}
              </TBody>
            </Table>
          </TableWrap>
        )}
      </Card>
      {data.slowPages.length > 0 && (
        <Card>
          <CardHeader title="Slowest pages" description="Ranked by Largest Contentful Paint. Pages with very few samples can be unrepresentative." />
          <TableWrap>
            <Table>
              <THead><Tr><Th>Page</Th><Th className="text-right">LCP (p75)</Th><Th>Rating</Th><Th className="text-right">Samples</Th></Tr></THead>
              <TBody>
                {data.slowPages.map((p) => (
                  <Tr key={p.path}>
                    <Td className="break-all font-mono text-xs">{p.path}</Td>
                    <Td className="text-right tabular-nums">{formatMs(p.p75)}</Td>
                    <Td><RatingBadge name="LCP" value={p.p75} /></Td>
                    <Td className="text-right tabular-nums">{p.samples}</Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
          </TableWrap>
        </Card>
      )}
    </>
  );
}

const percent = (n: number, total: number) => `${total ? ((n / total) * 100).toFixed(1) : "0"}%`;

async function Summary({ range }: { range: RangeKey }) {
  const [api, latency] = await Promise.all([getApiStats(range).catch(() => null), getDbLatency().catch(() => null)]);
  const o = api?.overall;
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard label="API typical delay (p50)" value={o?.p50 != null ? formatMs(o.p50) : "No data"} delta={o ? `${o.total} requests` : undefined} />
      <StatCard label="API slow delay (p95)" value={o?.p95 != null ? formatMs(o.p95) : "No data"} delta="19 in 20 requests are faster" />
      <StatCard
        label="API error rate"
        value={o && o.total ? percent(o.errors, o.total) : "No data"}
        delta={o ? `${o.errors} server errors, ${o.clientErrors} rejected requests` : undefined}
        deltaTone={o && o.errors > 0 ? "danger" : "neutral"}
      />
      <StatCard
        label="Database round trip"
        value={latency === null ? "Unreachable" : formatMs(latency)}
        delta={latency !== null && latency > 100 ? "High: host the database near your server" : "Measured just now"}
        deltaTone={latency === null || latency > 100 ? "danger" : "neutral"}
      />
    </div>
  );
}

async function ApiRoutes({ range }: { range: RangeKey }) {
  const api = await getApiStats(range).catch(() => null);
  if (!api) return <Failed what="API timings" />;
  return (
    <Card>
      <CardHeader title="Slowest API routes" description="Server time per request on the public API and webhooks." />
      {api.routes.length === 0 ? (
        <CardBody><EmptyState title="No API traffic yet" description="Timings appear once the store's API receives requests." /></CardBody>
      ) : (
        <TableWrap>
          <Table>
            <THead><Tr><Th>Route</Th><Th className="text-right">Requests</Th><Th className="text-right">p50</Th><Th className="text-right">p95</Th><Th className="text-right">Errors</Th></Tr></THead>
            <TBody>
              {api.routes.map((r) => (
                <Tr key={r.name}>
                  <Td className="break-all font-mono text-xs">{r.name}</Td>
                  <Td className="text-right tabular-nums">{r.total}</Td>
                  <Td className="text-right tabular-nums">{formatMs(r.p50 ?? 0)}</Td>
                  <Td className="text-right tabular-nums">{formatMs(r.p95 ?? 0)}</Td>
                  <Td className={`text-right tabular-nums ${r.errors ? "text-danger" : ""}`}>{percent(r.errors, r.total)}</Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        </TableWrap>
      )}
    </Card>
  );
}

async function Trend({ range }: { range: RangeKey }) {
  const rows = await getTrend(range).catch(() => null);
  if (!rows) return <Failed what="the speed trend" />;
  if (!rows.length) return null;
  const categories = rows.map((r) => {
    const iso = r.bucket.toISOString();
    return { key: iso, label: range === "24h" ? `${iso.slice(11, 13)}:00` : iso.slice(5, 10) };
  });
  return (
    <Card>
      <CardHeader title="Trend" description="Milliseconds over time (UTC). Lower is better." />
      <CardBody>
        <LineChart
          title="Page load and API delay over time"
          categories={categories}
          format="int"
          series={[
            { id: "lcp", label: "LCP p75 (ms)", values: rows.map((r) => (r.lcp === null ? null : Math.round(r.lcp))) },
            { id: "api", label: "API p95 (ms)", values: rows.map((r) => (r.api === null ? null : Math.round(r.api))) },
          ]}
        />
      </CardBody>
    </Card>
  );
}

async function SeoHealth() {
  const { checks, failed } = await getSeoHealth();
  return (
    <Card>
      <CardHeader title="SEO health" description="Checked against your current store data." />
      <CardBody className="space-y-4">
        {failed > 0 && <Alert tone="warning">{failed} check{failed === 1 ? "" : "s"} could not run. Reload to try again.</Alert>}
        <ul className="divide-y divide-border">
          {checks.map((c) => (
            <li key={c.id} className="flex flex-wrap items-start gap-3 py-3 first:pt-0 last:pb-0">
              <Badge tone={SEO_TONE[c.status].tone} className="w-16 justify-center">{SEO_TONE[c.status].label}</Badge>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-text">{c.label}</p>
                <p className="break-words text-sm text-muted">{c.detail}</p>
                {c.examples && c.examples.length > 0 && (
                  <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs">
                    {c.examples.map((e) => (
                      <Link key={e.href} href={e.href} className="text-accent underline underline-offset-2">{e.label}</Link>
                    ))}
                  </p>
                )}
              </div>
              {c.status !== "pass" && (
                <Link href={c.href} className="text-sm font-medium text-accent hover:underline">Open<span className="sr-only"> {c.label}</span></Link>
              )}
            </li>
          ))}
        </ul>
      </CardBody>
    </Card>
  );
}

const loading = (what: string) => <p className="rounded-xl border border-border bg-surface p-5 text-sm text-muted" role="status">Loading {what}…</p>;

async function SpeedView({ searchParams }: { searchParams: SP }) {
  try {
    await requirePermission("reports:read");
  } catch {
    redirect("/admin");
  }
  const range = parseRange((await searchParams).range);
  return (
    <div className="space-y-6">
      <PageHeader
        title="Store speed"
        description={`How fast your store has been over the last ${RANGE_LABEL[range]}, plus SEO health.`}
        actions={
          <SegmentedControl
            label="Time range"
            items={(Object.keys(RANGE_LABEL) as RangeKey[]).map((k) => ({ label: RANGE_LABEL[k], href: `/admin/speed?range=${k}`, active: k === range }))}
          />
        }
      />
      <Suspense key={`s-${range}`} fallback={loading("summary")}><Summary range={range} /></Suspense>
      <Suspense key={`v-${range}`} fallback={loading("visitor speed")}><Vitals range={range} /></Suspense>
      <Suspense key={`t-${range}`} fallback={loading("trend")}><Trend range={range} /></Suspense>
      <Suspense key={`a-${range}`} fallback={loading("API timings")}><ApiRoutes range={range} /></Suspense>
      <Suspense fallback={loading("SEO checks")}><SeoHealth /></Suspense>
      <Card>
        <CardHeader title="Google PageSpeed Insights" description="An on-demand lab test of your public home page, run by Google." />
        <CardBody><PageSpeedForm /></CardBody>
      </Card>
    </div>
  );
}

export default function SpeedPage({ searchParams }: { searchParams: SP }) {
  return (
    <Suspense fallback={loading("store speed")}>
      <SpeedView searchParams={searchParams} />
    </Suspense>
  );
}
