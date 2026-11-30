import { PageHeader } from "@/components/ui";
import { Breadcrumbs } from "@/components/ui/content";
import { requirePermission } from "@/lib/guard";
import { loadIntegrations } from "../load";
import AiCard from "./ai-card";

export default async function AiSettingsPage() {
  await requirePermission("integrations:manage");
  const providers = await loadIntegrations("AI");
  return (
    <div>
      <Breadcrumbs items={[{ label: "Settings", href: "/admin/settings" }, { label: "AI providers" }]} />
      <PageHeader
        title="AI providers"
        description="Bring your own API key. Keys are encrypted at rest and never shown again. AI reports only read aggregated store data through read-only tools; no customer PII is sent."
      />
      <div className="grid gap-4 lg:grid-cols-2">
        {providers.map((p) => (
          <AiCard key={p.provider} p={p} />
        ))}
      </div>
    </div>
  );
}
