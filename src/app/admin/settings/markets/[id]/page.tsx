import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { PageHeader, Badge } from "@/components/ui";
import { Breadcrumbs } from "@/components/ui/content";
import { requirePermission } from "@/lib/guard";
import { loadFormContext } from "../loaders";
import { MarketForm } from "../market-form";

export default async function EditMarketPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("markets:manage");
  const { id } = await params;
  if (!/^[A-Za-z0-9_-]{1,40}$/.test(id)) notFound();
  const market = await db.market.findUnique({ where: { id } });
  if (!market) notFound();
  const ctx = await loadFormContext(id);
  return (
    <div>
      <Breadcrumbs items={[{ label: "Settings", href: "/admin/settings" }, { label: "Markets", href: "/admin/settings/markets" }, { label: market.name }]} />
      <PageHeader title={market.name} description={`Handle: ${market.handle}`} actions={market.isPrimary ? <Badge tone="info">Primary market</Badge> : undefined} />
      <MarketForm
        initial={{
          id: market.id,
          name: market.name,
          handle: market.handle,
          countries: market.countries,
          currency: market.currency,
          fxRate: market.fxRate == null ? "" : String(market.fxRate),
          adjustmentPct: String(market.priceAdjustmentBp / 100),
          roundingMode: market.roundingMode,
          includesTax: market.includesTax,
          isActive: market.isActive,
          isPrimary: market.isPrimary,
        }}
        taken={ctx.taken}
        baseCurrency={ctx.baseCurrency}
        samples={ctx.samples}
      />
    </div>
  );
}
