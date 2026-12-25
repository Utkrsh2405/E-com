import Link from "next/link";
import { requirePermission } from "@/lib/guard";
import { parseInventoryParams, PAGE_SIZES, VIEWS, type InventoryParams } from "@/lib/inventory/params";
import { getLowStockThreshold, inventorySummary, listInventory } from "@/lib/inventory/queries";
import { Alert, Button, ButtonLink, Input, PageHeader, Pagination, Select, StatCard } from "@/components/ui";
import { InventoryTable } from "./inventory-table";

const VIEW_LABEL: Record<(typeof VIEWS)[number], string> = {
  all: "All variants", low: "Low stock", out: "Out of stock", tracked: "Tracked", untracked: "Not tracked", backorder: "Backorder allowed",
};

function href(p: InventoryParams, over: Partial<InventoryParams>) {
  const n = { ...p, ...over };
  const sp = new URLSearchParams();
  if (n.q) sp.set("q", n.q);
  if (n.view !== "all") sp.set("view", n.view);
  if (n.size !== 50) sp.set("size", String(n.size));
  if (n.page > 1) sp.set("page", String(n.page));
  const s = sp.toString();
  return `/admin/inventory${s ? `?${s}` : ""}`;
}

const money = (paise: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(paise / 100);

export default async function InventoryPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requirePermission("products:read");
  const canWrite = user.permissions.includes("inventory:write");
  const p = parseInventoryParams(await searchParams);
  const low = await getLowStockThreshold();
  const [{ total, rows }, summary] = await Promise.all([listInventory(p, low), inventorySummary(low)]);
  const pages = Math.max(1, Math.ceil(total / p.size));
  const exportQs = new URLSearchParams({ ...(p.q ? { q: p.q } : {}), ...(p.view !== "all" ? { view: p.view } : {}) }).toString();

  return (
    <div>
      <PageHeader
        title="Inventory"
        description="Track stock by variant, adjust in bulk and review every change."
        actions={<ButtonLink href={`/admin/inventory/export${exportQs ? `?${exportQs}` : ""}`} variant="secondary" prefetch={false}>Export CSV</ButtonLink>}
      />

      {(summary.lowCount > 0 || summary.outCount > 0) && (
        <Alert tone="warning" title="Stock needs attention" className="mb-4">
          {summary.outCount > 0 && <><Link className="underline" href="/admin/inventory?view=out">{summary.outCount} out of stock</Link>{summary.lowCount > 0 ? " and " : ""}</>}
          {summary.lowCount > 0 && <Link className="underline" href="/admin/inventory?view=low">{summary.lowCount} low (at or below {low})</Link>}
          {" "}variant{summary.lowCount + summary.outCount === 1 ? "" : "s"}.
        </Alert>
      )}

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Stock value (cost)" value={money(summary.costPaise)} delta={summary.missingCost ? `${summary.missingCost} variants without cost` : undefined} deltaTone="danger" />
        <StatCard label="Retail value" value={money(summary.retailPaise)} />
        <StatCard label="Units on hand" value={summary.units.toLocaleString("en-IN")} />
        <StatCard label="Variants" value={summary.variantCount.toLocaleString("en-IN")} />
      </div>

      <form className="mb-4 flex flex-col gap-2 sm:flex-row" method="get">
        <Input name="q" defaultValue={p.q} placeholder="Search SKU, barcode, product" aria-label="Search inventory" className="sm:max-w-xs" />
        <Select name="view" defaultValue={p.view} aria-label="Filter" className="sm:w-48">
          {VIEWS.map((v) => <option key={v} value={v}>{VIEW_LABEL[v]}</option>)}
        </Select>
        <Select name="size" defaultValue={String(p.size)} aria-label="Rows per page" className="sm:w-28">
          {PAGE_SIZES.map((s) => <option key={s} value={s}>{s} / page</option>)}
        </Select>
        <Button type="submit" variant="secondary">Apply</Button>
        {(p.q || p.view !== "all") && <ButtonLink href="/admin/inventory" variant="ghost">Clear</ButtonLink>}
      </form>

      <InventoryTable
        rows={rows.map((r) => ({
          id: r.id, sku: r.sku, barcode: r.barcode, title: r.title, stock: r.stock, allowBackorder: r.allowBackorder,
          productId: r.product.id, productTitle: r.product.title, tracked: r.product.trackInventory,
        }))}
        low={low}
        canWrite={canWrite}
        filtered={!!(p.q || p.view !== "all")}
      />
      <div className="mt-4">
        <Pagination
          summary={`${total.toLocaleString("en-IN")} variants - page ${Math.min(p.page, pages)} of ${pages}`}
          prevHref={p.page > 1 ? href(p, { page: p.page - 1 }) : null}
          nextHref={p.page < pages ? href(p, { page: p.page + 1 }) : null}
        />
      </div>
    </div>
  );
}
