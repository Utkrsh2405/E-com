import { requirePermission } from "@/lib/guard";
import { PAGE_SIZE, listDiscounts } from "@/lib/discounts/queries";
import { Alert, Button, ButtonLink, EmptyState, Input, PageHeader, Pagination, SegmentedControl, Select } from "@/components/ui";
import DiscountTable, { type Row } from "./discount-table";
import { valueLabel } from "./status-badge";

const TYPE_LABEL: Record<string, string> = { PERCENTAGE: "Percentage", FIXED_AMOUNT: "Fixed amount", FREE_SHIPPING: "Free shipping", BUY_X_GET_Y: "Buy X get Y" };
const STATUS_TABS = [["", "All"], ["active", "Active"], ["scheduled", "Scheduled"], ["expired", "Expired"], ["used_up", "Used up"], ["inactive", "Inactive"]] as const;

type SP = { q?: string; type?: string; method?: string; status?: string; page?: string; notice?: string };

export default async function DiscountsPage({ searchParams }: { searchParams: Promise<SP> }) {
  await requirePermission("discounts:manage");
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 80);
  const { items, total, page, pages } = await listDiscounts({ q, type: sp.type, method: sp.method, status: sp.status, page: Number(sp.page) || 1 });
  const href = (over: Partial<SP>) => {
    const p = new URLSearchParams();
    const merged = { q, type: sp.type, method: sp.method, status: sp.status, ...over };
    for (const [k, v] of Object.entries(merged)) if (v) p.set(k, String(v));
    return `?${p.toString()}`;
  };
  const rows: Row[] = items.map((d) => ({
    id: d.id, title: d.title, code: d.code, method: d.method, typeLabel: TYPE_LABEL[d.type] ?? d.type, valueLabel: valueLabel(d),
    status: d.status, used: d.usedCount, limit: d.usageLimit, ends: d.endsAt ? d.endsAt.toISOString().slice(0, 10) : null,
  }));
  const filtered = !!(q || sp.type || sp.method || sp.status);

  return (
    <div>
      <PageHeader
        title="Discounts"
        description="Coupon codes and automatic discounts."
        actions={
          <div className="flex flex-wrap gap-2">
            <ButtonLink href="/admin/discounts/batches" variant="secondary">Code batches</ButtonLink>
            <ButtonLink href="/admin/discounts/generate" variant="secondary">Bulk generate codes</ButtonLink>
            <ButtonLink href="/admin/gift-cards" variant="secondary">Gift cards</ButtonLink>
            <ButtonLink href="/admin/discounts/new" variant="primary">Create discount</ButtonLink>
          </div>
        }
      />
      {sp.notice && <Alert tone="success" className="mb-4">{sp.notice.slice(0, 200)}</Alert>}
      <SegmentedControl className="mb-3" items={STATUS_TABS.map(([v, label]) => ({ label, href: href({ status: v, page: undefined }), active: (sp.status ?? "") === v }))} />
      <form className="mb-4 flex flex-col gap-2 sm:flex-row" method="get">
        {sp.status && <input type="hidden" name="status" value={sp.status} />}
        <Input name="q" defaultValue={q} placeholder="Search name or code" aria-label="Search discounts" className="sm:max-w-xs" />
        <Select name="type" defaultValue={sp.type ?? ""} aria-label="Type" className="sm:w-44">
          <option value="">All types</option>
          {Object.entries(TYPE_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </Select>
        <Select name="method" defaultValue={sp.method ?? ""} aria-label="Method" className="sm:w-40">
          <option value="">All methods</option><option value="CODE">Code</option><option value="AUTOMATIC">Automatic</option>
        </Select>
        <Button type="submit" variant="secondary">Filter</Button>
        {filtered && <ButtonLink href="/admin/discounts" variant="ghost">Clear</ButtonLink>}
      </form>

      {rows.length === 0 ? (
        <EmptyState
          title={filtered ? "No discounts match" : "No discounts yet"}
          description={filtered ? "Try different filters." : "Create a coupon, an automatic sale or generate thousands of unique codes."}
          action={!filtered ? <ButtonLink href="/admin/discounts/new" variant="primary">Create discount</ButtonLink> : undefined}
        />
      ) : (
        <>
          <DiscountTable rows={rows} />
          <div className="mt-3 flex items-center justify-between">
            <a href="/api/admin/discounts/export?kind=discounts" className="text-sm text-muted hover:text-accent hover:underline">Export all as CSV</a>
            <Pagination prevHref={page > 1 ? href({ page: String(page - 1) }) : null} nextHref={page < pages ? href({ page: String(page + 1) }) : null} summary={`Page ${page} of ${pages} · ${total} discounts (${PAGE_SIZE}/page)`} />
          </div>
        </>
      )}
    </div>
  );
}
