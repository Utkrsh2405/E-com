import Link from "next/link";
import { Suspense } from "react";
import { AreaChart } from "@/components/charts/AreaChart";
import { BarChart } from "@/components/charts/BarChart";
import { ChartSkeleton } from "@/components/charts/chart-core";
import { CohortTable } from "@/components/charts/CohortTable";
import { DonutChart } from "@/components/charts/DonutChart";
import { formatInrPaise, formatInt, formatPercent } from "@/components/charts/format";
import { FunnelChart } from "@/components/charts/FunnelChart";
import { Heatmap } from "@/components/charts/Heatmap";
import { KpiCard } from "@/components/charts/KpiCard";
import { LineChart } from "@/components/charts/LineChart";
import { RankedList } from "@/components/charts/RankedList";
import { Alert, Badge, Card, CardBody, CardHeader, ButtonLink, Table, TableWrap, TBody, Td, Th, THead, Tr } from "@/components/ui";
import { getWidget } from "@/lib/reporting";
import { loadMarketingLinks } from "@/lib/reporting/marketing";
import type { ShareRow } from "@/lib/reporting/types";
import { WEEKDAYS, hourLabel } from "@/lib/reporting/time";
import { categoriesOf, seriesOf } from "./helpers";
import { WidgetError } from "./retry-button";
import { Grid, WidgetCard, type Env } from "./widget";

const shares = (rows: ShareRow[]) => rows.map((r) => ({ key: r.key, label: r.label, value: r.revenue, secondary: `${formatInt(r.orders)} orders` }));

/* ───────────────────────── KPI row ───────────────────────── */

async function KpiBody({ env }: { env: Env }) {
  let d;
  try {
    d = await getWidget("timeseries", env.ctx);
  } catch (e) {
    console.error("[dashboard] kpis failed", e instanceof Error ? e.message : e);
    return <WidgetError />;
  }
  const cl = d.compareLabel;
  const t = d.totals;
  const dl = d.deltas;
  const cur = d.current;
  return (
    <div className="grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
      <KpiCard label="Revenue" value={t.revenue} format="inr" delta={dl ? dl.revenue : undefined} compareLabel={cl} spark={cur.map((p) => p.revenue)} />
      <KpiCard label="Orders" value={t.orders} format="int" delta={dl ? dl.orders : undefined} compareLabel={cl} spark={cur.map((p) => p.orders)} />
      <KpiCard label="Average order value" value={t.aov} format="inr" delta={dl ? dl.aov : undefined} compareLabel={cl} spark={cur.map((p) => p.aov)} />
      <KpiCard label="Units sold" value={t.units} format="int" delta={dl ? dl.units : undefined} compareLabel={cl} spark={cur.map((p) => p.units)} />
      <KpiCard label="Refund rate" value={t.refundRate} format="pct" inverse delta={dl ? dl.refundRate : undefined} compareLabel={cl} spark={cur.map((p) => p.refundCount)} hint={`${formatInrPaise(t.refunds, true)} refunded`} />
      <KpiCard label="Cancellation rate" value={t.cancelRate} format="pct" inverse delta={dl ? dl.cancelRate : undefined} compareLabel={cl} spark={cur.map((p) => p.cancelled)} hint={`${formatInt(t.cancelled)} cancelled`} />
    </div>
  );
}

function KpiRow({ env }: { env: Env }) {
  return (
    <section aria-label="Key metrics" className="space-y-3">
      <Suspense fallback={<div className="grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">{Array.from({ length: 6 }, (_, i) => <ChartSkeleton key={i} height={116} />)}</div>}>
        <KpiBody env={env} />
      </Suspense>
      <p className="text-[12px] text-muted">
        Revenue and orders count paid and fulfilled orders. All times are Asia/Kolkata. Conversion rate is not shown: visitor sessions are not stored historically (see the Live tab for live sessions and carts).
      </p>
    </section>
  );
}

/* ───────────────────────── Overview ───────────────────────── */

export function OverviewTab({ env }: { env: Env }) {
  return (
    <div className="space-y-4">
      <KpiRow env={env} />
      <Grid>
        <WidgetCard
          id="timeseries"
          env={env}
          title="Revenue"
          description="Paid and fulfilled orders over time."
          className="lg:col-span-2"
          height={280}
          render={(d) => <AreaChart title="Revenue over time" categories={categoriesOf(d)} series={seriesOf(d, "revenue", "Revenue", (p) => p.revenue)} format="inr" height={280} />}
        />
        <WidgetCard
          id="timeseries"
          env={env}
          title="Orders"
          description="Paid and fulfilled orders."
          height={280}
          render={(d) => <AreaChart title="Orders over time" categories={categoriesOf(d)} series={seriesOf(d, "orders", "Orders", (p) => p.orders)} format="int" height={280} />}
        />
      </Grid>
      <Grid>
        <WidgetCard
          id="heatmap"
          env={env}
          title="Total orders by time"
          description="Paid orders by weekday and hour of day (IST) in the selected range."
          className="lg:col-span-2"
          height={230}
          render={(h) => (
            <div className="space-y-3">
              <Heatmap
                title="Orders by weekday and hour"
                rows={[...WEEKDAYS]}
                cols={Array.from({ length: 24 }, (_, i) => hourLabel(i))}
                colLabels={[0, 3, 6, 9, 12, 15, 18, 21]}
                layers={[
                  { id: "orders", label: "Orders", values: h.orders, format: "int" },
                  { id: "revenue", label: "Revenue", values: h.revenue, format: "inr" },
                ]}
              />
              {h.peak && (
                <p className="text-[13px] text-muted">
                  Busiest slot: <span className="font-medium text-text">{WEEKDAYS[h.peak.dow]} {hourLabel(h.peak.hour)}</span> with {formatInt(h.peak.orders)} orders.
                </p>
              )}
            </div>
          )}
        />
        <WidgetCard
          id="statusMix"
          env={env}
          title="Order status"
          description="All orders created in range."
          render={(rows) => <DonutChart title="Order status mix" items={rows.map((r) => ({ key: r.key, label: r.label, value: r.orders }))} format="int" centerLabel="Orders" />}
        />
      </Grid>
      <Grid>
        <WidgetCard
          id="topProducts"
          env={env}
          title="Top products"
          description="By revenue."
          className="lg:col-span-2"
          render={(rows) => (
            <RankedList
              format="inr"
              items={rows.slice(0, 8).map((p) => ({ key: p.key, label: p.title, value: p.revenue, secondary: `${formatInt(p.units)} units`, href: p.subtitle ? `/products/${p.subtitle}` : undefined }))}
            />
          )}
        />
        <WidgetCard
          id="paymentMix"
          env={env}
          title="Payment methods"
          description="Paid orders by revenue."
          render={(rows) => <DonutChart title="Payment method mix" items={rows.map((r) => ({ key: r.key, label: r.label, value: r.revenue }))} format="inr" centerLabel="Revenue" />}
        />
      </Grid>
    </div>
  );
}

/* ───────────────────────── Sales ───────────────────────── */

export function SalesTab({ env }: { env: Env }) {
  return (
    <div className="space-y-4">
      <KpiRow env={env} />
      <WidgetCard
        id="timeseries"
        env={env}
        title="Sales over time"
        description="Revenue and orders at the selected granularity."
        height={300}
        render={(d) => <LineChart title="Revenue by period" categories={categoriesOf(d)} series={seriesOf(d, "revenue", "Revenue", (p) => p.revenue)} format="inr" height={300} />}
      />
      <Grid>
        <WidgetCard
          id="timeseries"
          env={env}
          title="Average order value"
          description="Revenue divided by orders per period."
          className="lg:col-span-2"
          render={(d) => <LineChart title="Average order value" categories={categoriesOf(d)} series={seriesOf(d, "aov", "AOV", (p) => p.aov)} format="inr" />}
        />
        <WidgetCard
          id="timeseries"
          env={env}
          title="Units sold"
          render={(d) => <BarChart title="Units sold" categories={categoriesOf(d)} series={[{ id: "units", label: "Units", values: d.current.map((p) => p.units) }]} format="int" />}
        />
      </Grid>
      <Grid>
        <WidgetCard
          id="timeseries"
          env={env}
          title="Refunds"
          description="Value of refunded orders."
          className="lg:col-span-2"
          render={(d) => (
            <div className="space-y-3">
              <BarChart title="Refunds by period" categories={categoriesOf(d)} series={[{ id: "refunds", label: "Refunded", values: d.current.map((p) => p.refunds), color: "#D55E00" }]} format="inr" />
              <p className="text-[13px] text-muted">
                {formatInt(d.totals.refundCount)} refunded ({formatPercent(d.totals.refundRate)} of paid orders) and {formatInt(d.totals.cancelled)} cancelled ({formatPercent(d.totals.cancelRate)} of all orders).
              </p>
            </div>
          )}
        />
        <WidgetCard
          id="statusMix"
          env={env}
          title="Order funnel"
          description="Created, paid, then fulfilled."
          render={(rows) => {
            const n = (k: string) => rows.find((r) => r.key === k)?.orders ?? 0;
            const created = rows.reduce((s, r) => s + r.orders, 0);
            const paid = n("PAID") + n("FULFILLED") + n("REFUNDED");
            return (
              <FunnelChart
                steps={[
                  { key: "created", label: "Orders created", value: created },
                  { key: "paid", label: "Paid", value: paid },
                  { key: "fulfilled", label: "Fulfilled", value: n("FULFILLED") },
                ]}
              />
            );
          }}
        />
      </Grid>
      <Grid>
        <WidgetCard id="collections" env={env} title="By collection" description="Products in several collections count in each." render={(rows) => <RankedList format="inr" showShare items={rows.map((r) => ({ key: r.key, label: r.title, value: r.revenue, secondary: `${formatInt(r.units)} units` }))} />} />
        <WidgetCard id="states" env={env} title="By state" description="Shipping state of paid orders." render={(rows) => <RankedList format="inr" showShare items={shares(rows)} />} />
        <WidgetCard id="cities" env={env} title="By city" render={(rows) => <RankedList format="inr" items={shares(rows)} />} />
      </Grid>
    </div>
  );
}

/* ───────────────────────── Customers ───────────────────────── */

export function CustomersTab({ env }: { env: Env }) {
  return (
    <div className="space-y-4">
      <Grid>
        <WidgetCard
          id="newReturning"
          env={env}
          title="New vs returning customers"
          description="Paid orders, split by whether it was the customer's first."
          className="lg:col-span-2"
          height={280}
          render={(d) => (
            <div className="space-y-3">
              <BarChart
                title="New versus returning orders"
                mode="stacked"
                format="int"
                height={260}
                categories={d.points.map((p) => ({ key: p.key, label: p.label }))}
                series={[
                  { id: "new", label: "New", values: d.points.map((p) => p.newOrders) },
                  { id: "ret", label: "Returning", values: d.points.map((p) => p.returningOrders) },
                ]}
              />
              <p className="text-[12px] text-muted">{d.note}</p>
            </div>
          )}
        />
        <WidgetCard
          id="repeat"
          env={env}
          title="Repeat purchase rate"
          description="Buyers in range with 2+ lifetime orders."
          render={(r) => (
            <div className="space-y-2">
              <p className="text-3xl font-semibold tabular-nums text-text">{formatPercent(r.rate)}</p>
              <p className="text-[13px] text-muted">{formatInt(r.repeaters)} of {formatInt(r.buyers)} registered buyers have ordered more than once.</p>
            </div>
          )}
        />
      </Grid>
      <WidgetCard
        id="newReturning"
        env={env}
        title="Revenue: new vs returning"
        render={(d) => (
          <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
            <DonutChart
              title="Revenue split"
              format="inr"
              items={[
                { key: "new", label: "New customers", value: d.totals.newRevenue, color: "#0072B2" },
                { key: "ret", label: "Returning customers", value: d.totals.returningRevenue, color: "#E69F00" },
              ]}
              centerLabel="Revenue"
            />
          </div>
        )}
      />
      <WidgetCard
        id="cohorts"
        env={env}
        title="Cohort retention"
        description="Share of each first-order-month cohort that ordered again. Independent of the date range (last 12 months)."
        height={280}
        render={(c) => (
          <div className="space-y-2">
            <CohortTable cohorts={c.cohorts} maxOffset={c.maxOffset} />
            <p className="text-[12px] text-muted">{c.note}</p>
          </div>
        )}
      />
      <WidgetCard
        id="topCustomers"
        env={env}
        title="Top customers by lifetime value"
        description="Emails are partially masked."
        bare
        render={(rows) =>
          rows.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted">No customer orders yet.</p>
          ) : (
            <TableWrap>
              <Table>
                <THead>
                  <Tr>
                    <Th>Customer</Th>
                    <Th>Email</Th>
                    <Th className="text-right">Orders</Th>
                    <Th className="text-right">Lifetime value</Th>
                  </Tr>
                </THead>
                <TBody>
                  {rows.map((r, i) => (
                    <Tr key={i}>
                      <Td>{r.name}</Td>
                      <Td className="font-mono text-xs text-muted">{r.email}</Td>
                      <Td className="text-right tabular-nums">{formatInt(r.orders)}</Td>
                      <Td className="text-right tabular-nums">{formatInrPaise(r.ltv)}</Td>
                    </Tr>
                  ))}
                </TBody>
              </Table>
            </TableWrap>
          )
        }
      />
    </div>
  );
}

/* ───────────────────────── Products ───────────────────────── */

export function ProductsTab({ env }: { env: Env }) {
  return (
    <div className="space-y-4">
      <Grid>
        <WidgetCard
          id="topProducts"
          env={env}
          title="Top products"
          description="By revenue in range."
          className="lg:col-span-2"
          height={320}
          render={(rows) => (
            <RankedList
              format="inr"
              showShare
              items={rows.map((p) => ({ key: p.key, label: p.title, value: p.revenue, secondary: `${formatInt(p.units)} units`, href: p.subtitle ? `/products/${p.subtitle}` : undefined }))}
            />
          )}
        />
        <WidgetCard
          id="lowStock"
          env={env}
          title="Low stock"
          description="Active variants with 10 or fewer in stock."
          bare
          render={(rows) =>
            rows.length === 0 ? (
              <p className="p-6 text-center text-sm text-muted">Nothing is running low.</p>
            ) : (
              <ul className="divide-y divide-border text-[13px]">
                {rows.map((r) => (
                  <li key={r.sku} className="flex items-center justify-between gap-3 px-5 py-2.5">
                    <span className="min-w-0">
                      <span className="block truncate font-medium text-text">{r.title}</span>
                      <span className="block truncate font-mono text-[11px] text-muted">{r.sku} &middot; {r.sold30} sold in 30d{r.daysCover !== null ? ` · ~${r.daysCover}d cover` : ""}</span>
                    </span>
                    <Badge tone={r.stock === 0 ? "danger" : "warning"}>{r.stock === 0 ? "Out" : `${r.stock} left`}</Badge>
                  </li>
                ))}
              </ul>
            )
          }
        />
      </Grid>
      <WidgetCard
        id="variants"
        env={env}
        title="Variant performance"
        bare
        render={(rows) =>
          rows.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted">No sales in this period.</p>
          ) : (
            <TableWrap>
              <Table>
                <THead>
                  <Tr>
                    <Th>Variant</Th>
                    <Th>SKU</Th>
                    <Th className="text-right">Units</Th>
                    <Th className="text-right">Revenue</Th>
                    <Th className="text-right">In stock</Th>
                  </Tr>
                </THead>
                <TBody>
                  {rows.map((r) => (
                    <Tr key={r.key}>
                      <Td>{r.title}</Td>
                      <Td className="font-mono text-xs text-muted">{r.subtitle}</Td>
                      <Td className="text-right tabular-nums">{formatInt(r.units)}</Td>
                      <Td className="text-right tabular-nums">{formatInrPaise(r.revenue)}</Td>
                      <Td className="text-right tabular-nums">{r.stock === null || r.stock === undefined ? "-" : formatInt(r.stock)}</Td>
                    </Tr>
                  ))}
                </TBody>
              </Table>
            </TableWrap>
          )
        }
      />
    </div>
  );
}

/* ───────────────────────── Marketing ───────────────────────── */

async function LinksBody() {
  let links;
  try {
    links = await loadMarketingLinks();
  } catch {
    return null;
  }
  const items = [
    { key: "clarity", label: "Open in Clarity", url: links.clarity?.url },
    { key: "ga4", label: "Open GA4", url: links.ga4?.url },
    { key: "meta", label: "Open Meta Events Manager", url: links.meta?.url },
  ].filter((i): i is { key: string; label: string; url: string } => Boolean(i.url));
  if (items.length === 0) {
    return (
      <Alert tone="info">
        Connect Microsoft Clarity, Google Analytics 4 or Meta Pixel in <Link href="/admin/settings" className="underline">Settings</Link> to get quick links to their dashboards here.
      </Alert>
    );
  }
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((i) => (
        <ButtonLink key={i.key} href={i.url} variant="secondary" size="sm" target="_blank" rel="noopener noreferrer">
          {i.label} <span aria-hidden="true">&#8599;</span>
          <span className="sr-only"> (opens in a new tab)</span>
        </ButtonLink>
      ))}
    </div>
  );
}

export function MarketingTab({ env }: { env: Env }) {
  return (
    <div className="space-y-4">
      <Suspense fallback={<ChartSkeleton height={36} />}>
        <LinksBody />
      </Suspense>
      <Grid>
        <WidgetCard
          id="utmSource"
          env={env}
          title="Revenue by UTM source"
          className="lg:col-span-2"
          height={280}
          render={(d) => (
            <div className="space-y-3">
              <BarChart
                title="Revenue by UTM source"
                orientation="horizontal"
                format="inr"
                categories={d.rows.map((r) => ({ key: r.key, label: r.key }))}
                series={[{ id: "rev", label: "Revenue", values: d.rows.map((r) => r.revenue) }]}
                emptyLabel="No UTM-tagged orders in this period"
              />
              <p className="text-[12px] text-muted">
                {formatPercent(1 - d.untaggedShare, 0)} of paid orders carry UTM tags. The rest are direct, untagged or offline.
              </p>
            </div>
          )}
        />
        <WidgetCard
          id="utmMedium"
          env={env}
          title="Orders by medium"
          render={(d) => <DonutChart title="Orders by UTM medium" format="int" items={d.rows.map((r) => ({ key: r.key, label: r.key, value: r.orders }))} centerLabel="Orders" emptyLabel="No UTM-tagged orders" />}
        />
      </Grid>
      <WidgetCard
        id="utmCampaign"
        env={env}
        title="Campaign performance"
        description="Ad attribution from order UTM parameters."
        bare
        render={(d) =>
          d.rows.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted">No campaign-tagged orders in this period.</p>
          ) : (
            <TableWrap>
              <Table>
                <THead>
                  <Tr>
                    <Th>Campaign</Th>
                    <Th className="text-right">Orders</Th>
                    <Th className="text-right">Revenue</Th>
                    <Th className="text-right">AOV</Th>
                    <Th className="text-right">Share</Th>
                  </Tr>
                </THead>
                <TBody>
                  {d.rows.map((r) => (
                    <Tr key={r.key}>
                      <Td className="max-w-64 truncate">{r.key}</Td>
                      <Td className="text-right tabular-nums">{formatInt(r.orders)}</Td>
                      <Td className="text-right tabular-nums">{formatInrPaise(r.revenue)}</Td>
                      <Td className="text-right tabular-nums">{formatInrPaise(r.aov)}</Td>
                      <Td className="text-right tabular-nums">{formatPercent(r.share, 0)}</Td>
                    </Tr>
                  ))}
                </TBody>
              </Table>
            </TableWrap>
          )
        }
      />
      <Card>
        <CardHeader title="About attribution" />
        <CardBody className="text-[13px] text-muted">
          Figures come from UTM parameters saved on each order at checkout (last-touch). Ad spend, impressions and sessions live in your ad platforms and Clarity/GA4, so ROAS and conversion rate are not computed here.
        </CardBody>
      </Card>
    </div>
  );
}
