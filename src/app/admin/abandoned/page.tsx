import { requirePermission } from "@/lib/guard";
import { getAbandonedConfig } from "@/lib/abandoned/config";
import { filtersSchema, getKpis, listCheckouts, STATUSES } from "@/lib/abandoned/queries";
import { Button, ButtonLink, EmptyState, Input, PageHeader, Pagination, SegmentedControl, Select, StatCard } from "@/components/ui";
import AbandonedTable from "./AbandonedTable";
import SettingsForm from "./SettingsForm";

export default async function AbandonedPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requirePermission("abandoned:manage");
  const raw = await searchParams;
  const f = filtersSchema.parse(Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v])));
  const [kpi, list, cfg] = await Promise.all([getKpis(), listCheckouts(f), getAbandonedConfig()]);
  const href = (o: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ status: f.status, q: f.q, age: f.age, ...o })) if (v) p.set(k, v);
    const s = p.toString();
    return s ? `?${s}` : "?";
  };
  const exportHref = `/admin/abandoned/export${href({ page: undefined })}`;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Abandoned checkouts"
        description="Recover lost sales with automatic, consent-aware reminder emails."
        actions={<ButtonLink href={exportHref} variant="secondary">Export CSV</ButtonLink>}
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Abandoned value (open)" value={kpi.abandonedValue} />
        <StatCard label="Open checkouts" value={String(kpi.openCount)} />
        <StatCard label="Recovery rate (30d)" value={`${kpi.recoveryRatePct}%`} delta={`${kpi.recoveredCount} of ${kpi.created}`} />
        <StatCard label="Recovered revenue (30d)" value={kpi.recoveredRevenue} />
      </div>
      <SegmentedControl
        items={[{ label: "All", href: href({ status: undefined, page: undefined }), active: !f.status }, ...STATUSES.map((s) => ({ label: s[0] + s.slice(1).toLowerCase(), href: href({ status: s, page: undefined }), active: f.status === s }))]}
      />
      <form method="get" className="flex flex-wrap gap-2">
        {f.status && <input type="hidden" name="status" value={f.status} />}
        <Input name="q" defaultValue={f.q ?? ""} placeholder="Search email" aria-label="Search by email" className="max-w-xs" />
        <Select name="age" defaultValue={f.age ?? ""} aria-label="Inactive for" className="w-40">
          <option value="">Any age</option>
          <option value="1h">Older than 1 hour</option>
          <option value="24h">Older than 24 hours</option>
          <option value="7d">Older than 7 days</option>
          <option value="30d">Older than 30 days</option>
        </Select>
        <Button type="submit" variant="secondary">Filter</Button>
      </form>
      {list.rows.length === 0 ? (
        <EmptyState title="No abandoned checkouts" description={f.status || f.q || f.age ? "Nothing matches your filters." : "Checkouts appear here when a shopper enters their email but does not place an order."} />
      ) : (
        <>
          <AbandonedTable rows={list.rows} />
          <div className="flex justify-end">
            <Pagination prevHref={f.page > 1 ? href({ page: String(f.page - 1) }) : null} nextHref={f.page < list.pages ? href({ page: String(f.page + 1) }) : null} summary={`Page ${f.page} of ${list.pages} · ${list.total} checkouts`} />
          </div>
        </>
      )}
      <SettingsForm config={cfg} />
    </div>
  );
}
