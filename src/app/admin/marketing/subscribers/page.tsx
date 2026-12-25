import { requirePermission } from "@/lib/guard";
import { listSubscribers } from "@/lib/marketing/subscribers";
import { Button, ButtonLink, EmptyState, Input, PageHeader, Pagination, StatCard } from "@/components/ui";
import SubscriberTable from "./SubscriberTable";

const PER = 50;

export default async function SubscribersPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  await requirePermission("settings:manage");
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().toLowerCase().slice(0, 100);
  const page = Math.max(1, Math.min(10_000, Number(sp.page) || 1));
  const all = (await listSubscribers()).slice().reverse();
  const filtered = q ? all.filter((s) => s.email.toLowerCase().includes(q)) : all;
  const pages = Math.max(1, Math.ceil(filtered.length / PER));
  const rows = filtered.slice((page - 1) * PER, page * PER).map((s) => ({ email: s.email, at: s.at, source: s.source, unsubscribed: !!s.unsubscribed }));
  const href = (p: number) => `?${new URLSearchParams({ ...(q ? { q } : {}), page: String(p) })}`;
  return (
    <div className="space-y-6">
      <PageHeader title="Subscribers" description="People who signed up through your storefront popup." actions={<ButtonLink href="/admin/marketing/subscribers/export" variant="secondary">Export CSV</ButtonLink>} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Subscribed" value={String(all.filter((s) => !s.unsubscribed).length)} />
        <StatCard label="Unsubscribed" value={String(all.filter((s) => s.unsubscribed).length)} />
        <StatCard label="Total" value={String(all.length)} />
      </div>
      <form method="get" className="flex gap-2">
        <Input name="q" defaultValue={q} placeholder="Search email" aria-label="Search subscribers" className="max-w-xs" />
        <Button type="submit" variant="secondary">Search</Button>
      </form>
      {rows.length === 0 ? (
        <EmptyState title="No subscribers" description={q ? "Nothing matches your search." : "Enable the email-capture popup under Popups & banners to start collecting signups."} />
      ) : (
        <>
          <SubscriberTable rows={rows} />
          <div className="flex justify-end"><Pagination prevHref={page > 1 ? href(page - 1) : null} nextHref={page < pages ? href(page + 1) : null} summary={`Page ${page} of ${pages} · ${filtered.length} subscribers`} /></div>
        </>
      )}
    </div>
  );
}
