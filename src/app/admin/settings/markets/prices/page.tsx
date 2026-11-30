import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/guard";
import { Alert, ButtonLink, EmptyState, Input, PageHeader, Pagination, Select, Button } from "@/components/ui";
import { Breadcrumbs } from "@/components/ui/content";
import { minorToMajorString } from "@/lib/markets/pricing";
import { ImportPanel } from "./import-panel";
import { PriceGrid, type GridRow } from "./price-grid";

const PAGE = 50;

export default async function PriceListsPage({ searchParams }: { searchParams: Promise<{ q?: string; market?: string; page?: string }> }) {
  await requirePermission("markets:manage");
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 100);
  const page = Math.min(10_000, Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1));
  const handle = (sp.market ?? "").toLowerCase().slice(0, 40);

  const allMarkets = await db.market.findMany({ where: { isActive: true }, orderBy: [{ isPrimary: "desc" }, { name: "asc" }] });
  const base = allMarkets.find((m) => m.isPrimary)?.currency ?? "INR";
  const priced = allMarkets.filter((m) => !m.isPrimary);
  const shown = handle ? priced.filter((m) => m.handle === handle) : priced;

  const header = (
    <>
      <Breadcrumbs items={[{ label: "Settings", href: "/admin/settings" }, { label: "Markets", href: "/admin/settings/markets" }, { label: "Price lists" }]} />
      <PageHeader title="Price lists" description="Edit variant prices for every market in one grid. Explicit prices override automatic conversion." />
    </>
  );
  if (!priced.length) {
    return (
      <div>
        {header}
        <EmptyState title="No non-primary markets" description="Create at least one additional active market to manage price lists." action={<ButtonLink href="/admin/settings/markets/new" variant="primary">Add market</ButtonLink>} />
      </div>
    );
  }

  const where: Prisma.ProductVariantWhereInput = q
    ? { OR: [{ sku: { contains: q, mode: "insensitive" } }, { title: { contains: q, mode: "insensitive" } }, { product: { title: { contains: q, mode: "insensitive" } } }] }
    : {};
  const [total, variants] = await Promise.all([
    db.productVariant.count({ where }),
    db.productVariant.findMany({
      where,
      orderBy: [{ productId: "asc" }, { position: "asc" }, { sku: "asc" }],
      skip: (page - 1) * PAGE,
      take: PAGE,
      select: {
        id: true,
        sku: true,
        title: true,
        pricePaise: true,
        comparePaise: true,
        product: { select: { title: true } },
        marketPrices: { where: { marketId: { in: shown.map((m) => m.id) } }, select: { marketId: true, pricePaise: true, comparePaise: true } },
      },
    }),
  ]);
  const curOf = new Map(shown.map((m) => [m.id, m.currency]));
  const rows: GridRow[] = variants.map((v) => ({
    id: v.id,
    sku: v.sku,
    product: v.product.title,
    variant: v.title,
    pricePaise: v.pricePaise,
    comparePaise: v.comparePaise,
    explicit: Object.fromEntries(
      v.marketPrices.map((p) => [p.marketId, { price: minorToMajorString(p.pricePaise, curOf.get(p.marketId)!), compare: p.comparePaise ? minorToMajorString(p.comparePaise, curOf.get(p.marketId)!) : "" }]),
    ),
  }));
  const pages = Math.max(1, Math.ceil(total / PAGE));
  const href = (p: number) => `?${new URLSearchParams({ ...(q && { q }), ...(handle && { market: handle }), page: String(p) })}`;

  return (
    <div className="space-y-4">
      {header}
      <form method="get" className="flex flex-col gap-2 sm:flex-row">
        <Input name="q" defaultValue={q} placeholder="Search SKU, variant or product" aria-label="Search variants" className="sm:max-w-xs" />
        <Select name="market" defaultValue={handle} aria-label="Market filter" className="sm:max-w-[14rem]">
          <option value="">All markets</option>
          {priced.map((m) => (
            <option key={m.id} value={m.handle}>
              {m.name} ({m.currency})
            </option>
          ))}
        </Select>
        <Button type="submit" variant="secondary">
          Filter
        </Button>
        <div className="sm:ml-auto">
          <ButtonLink href={`/admin/settings/markets/prices/export?market=${encodeURIComponent(handle || "all")}`} variant="secondary" prefetch={false}>
            Export CSV
          </ButtonLink>
        </div>
      </form>
      {handle && shown.length === 0 && <Alert tone="warning">No active market with handle &quot;{handle}&quot;.</Alert>}
      {rows.length === 0 ? (
        <EmptyState title="No variants found" description={q ? "Try a different search." : "Create products first."} />
      ) : (
        <PriceGrid key={`${q}|${handle}|${page}`} markets={shown.map((m) => ({ id: m.id, name: m.name, handle: m.handle, currency: m.currency, fxRate: m.fxRate, priceAdjustmentBp: m.priceAdjustmentBp, roundingMode: m.roundingMode }))} rows={rows} baseCurrency={base} />
      )}
      <Pagination prevHref={page > 1 ? href(page - 1) : null} nextHref={page < pages ? href(page + 1) : null} summary={`Page ${page} of ${pages} - ${total} variants`} />
      <ImportPanel markets={priced.map((m) => ({ handle: m.handle, name: m.name }))} />
    </div>
  );
}
