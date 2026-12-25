import { PageHeader } from "@/components/ui";
import { Breadcrumbs } from "@/components/ui/content";
import { requirePermission } from "@/lib/guard";
import { loadIntegrations } from "../load";
import AdsCard from "./ads-card";

export default async function AdsSettingsPage() {
  await requirePermission("integrations:manage");
  const providers = await loadIntegrations("ADS");
  return (
    <div>
      <Breadcrumbs items={[{ label: "Settings", href: "/admin/settings" }, { label: "Ads & analytics" }]} />
      <PageHeader
        title="Ads & analytics"
        description="Pixels load on the storefront only for visitors who accept marketing cookies and have not enabled Do-Not-Track."
      />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {providers.map((p) => (
          <AdsCard key={p.provider} p={p} />
        ))}
      </div>
    </div>
  );
}
