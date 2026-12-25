import { PageHeader } from "@/components/ui";
import { Breadcrumbs } from "@/components/ui/content";
import { requirePermission } from "@/lib/guard";
import { loadIntegrations } from "../load";
import ProviderCard from "../provider-card";

export default async function CourierSettingsPage() {
  await requirePermission("integrations:manage");
  const providers = await loadIntegrations("COURIER");
  return (
    <div>
      <Breadcrumbs items={[{ label: "Settings", href: "/admin/settings" }, { label: "Couriers" }]} />
      <PageHeader title="Couriers" description="Connect shipping partners to create and track shipments." />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {providers.map((p) => (
          <ProviderCard key={p.provider} p={p} />
        ))}
      </div>
    </div>
  );
}
