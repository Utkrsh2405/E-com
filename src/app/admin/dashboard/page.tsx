import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ChartSkeleton } from "@/components/charts/chart-core";
import { PageHeader, SegmentedControl } from "@/components/ui";
import { getLiveSnapshot } from "@/lib/analytics/snapshot";
import { requirePermission } from "@/lib/guard";
import { PRESETS, buildContext, detectPreset, paramsFromSearch } from "@/lib/reporting/range";
import { LiveDashboard } from "./live-dashboard";
import { CustomersTab, MarketingTab, OverviewTab, ProductsTab, SalesTab } from "./tabs";
import { DashboardToolbar } from "./toolbar";
import type { Env } from "./widget";

export const metadata = { title: "Analytics dashboard" };

const TABS = [
  ["overview", "Overview"],
  ["sales", "Sales"],
  ["customers", "Customers"],
  ["products", "Products"],
  ["marketing", "Marketing"],
  ["live", "Live"],
] as const;
type Tab = (typeof TABS)[number][0];

type SP = Promise<Record<string, string | string[] | undefined>>;

async function LiveTab() {
  const initial = await getLiveSnapshot();
  return <LiveDashboard initial={initial} />;
}

export default async function DashboardPage({ searchParams }: { searchParams: SP }) {
  let user: Awaited<ReturnType<typeof requirePermission>>;
  try {
    user = await requirePermission("reports:read");
  } catch {
    redirect("/admin");
  }
  const sp = await searchParams;

  const rawTab = typeof sp.tab === "string" ? sp.tab : "overview";
  const tab: Tab = TABS.some(([id]) => id === rawTab) ? (rawTab as Tab) : "overview";

  const params = paramsFromSearch(sp);
  const ctx = buildContext(params);
  const rangeParam = typeof sp.range === "string" && (PRESETS as readonly string[]).includes(sp.range) ? sp.range : null;
  const preset = rangeParam ?? detectPreset(ctx.current.from, ctx.current.to);

  const base = new URLSearchParams();
  if (rangeParam) base.set("range", rangeParam);
  if (!rangeParam || rangeParam === "custom") {
    base.set("range", "custom");
    base.set("from", ctx.current.from);
    base.set("to", ctx.current.to);
  }
  if (params.compare !== "none") base.set("compare", params.compare);
  if (params.granularity !== "auto") base.set("granularity", params.granularity);

  const qs = new URLSearchParams({
    from: ctx.current.from,
    to: ctx.current.to,
    compare: params.compare,
    granularity: params.granularity,
  }).toString();
  const env: Env = { ctx, canExport: user.permissions.includes("reports:export"), qs };

  return (
    <div>
      <PageHeader
        title="Analytics"
        description="Sales, customers, products and marketing performance. Figures come from your orders; money is in INR and times are Asia/Kolkata."
      />
      <DashboardToolbar
        key={`${ctx.current.from}|${ctx.current.to}|${preset}`}
        tab={tab}
        preset={preset}
        from={ctx.current.from}
        to={ctx.current.to}
        compare={params.compare}
        granularity={params.granularity}
        effectiveGranularity={ctx.granularity}
        generatedAt={ctx.generatedAt}
        live={tab === "live"}
      />
      <div className="mb-5 overflow-x-auto">
        <SegmentedControl
          items={TABS.map(([id, label]) => ({
            label,
            href: `/admin/dashboard?${new URLSearchParams({ ...Object.fromEntries(base), tab: id }).toString()}`,
            active: id === tab,
          }))}
        />
      </div>

      {tab === "overview" && <OverviewTab env={env} />}
      {tab === "sales" && <SalesTab env={env} />}
      {tab === "customers" && <CustomersTab env={env} />}
      {tab === "products" && <ProductsTab env={env} />}
      {tab === "marketing" && <MarketingTab env={env} />}
      {tab === "live" && (
        <Suspense fallback={<ChartSkeleton height={320} />}>
          <LiveTab />
        </Suspense>
      )}
    </div>
  );
}
