import { PageHeader } from "@/components/ui";
import { Breadcrumbs } from "@/components/ui/content";
import { requirePermission } from "@/lib/guard";
import { loadFormContext } from "../loaders";
import { MarketForm } from "../market-form";

export default async function NewMarketPage() {
  await requirePermission("markets:manage");
  const ctx = await loadFormContext();
  return (
    <div>
      <Breadcrumbs items={[{ label: "Settings", href: "/admin/settings" }, { label: "Markets", href: "/admin/settings/markets" }, { label: "New market" }]} />
      <PageHeader
        title="New market"
        description={ctx.hasPrimary ? "Add a country group with its own currency and pricing." : "This first market becomes your primary market and defines the store base currency."}
      />
      <MarketForm
        initial={{ name: "", handle: "", countries: [], currency: "", fxRate: "", adjustmentPct: "0", roundingMode: "none", includesTax: true, isActive: true, isPrimary: !ctx.hasPrimary }}
        taken={ctx.taken}
        baseCurrency={ctx.baseCurrency}
        samples={ctx.samples}
      />
    </div>
  );
}
