import { PageHeader } from "@/components/ui";
import { Breadcrumbs } from "@/components/ui/content";
import { requirePermission } from "@/lib/guard";
import { loadIntegrations } from "../load";
import ProviderCard from "../provider-card";
import { PaymentTester } from "./payment-tester";

export default async function PaymentSettingsPage() {
  await requirePermission("integrations:manage");
  const providers = await loadIntegrations("PAYMENT");
  return (
    <div>
      <Breadcrumbs items={[{ label: "Settings", href: "/admin/settings" }, { label: "Payments" }]} />
      <PageHeader title="Payments" description="Accept payments with the gateways you enable. Credentials are encrypted at rest." />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {providers.map((p) => (
          <ProviderCard key={p.provider} p={p} />
        ))}
      </div>
      <PaymentTester />
    </div>
  );
}
