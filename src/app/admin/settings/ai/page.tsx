import { Alert, PageHeader } from "@/components/ui";
import { Breadcrumbs } from "@/components/ui/content";
import { getAiFeatureFlags, getDefaultProvider } from "@/lib/ai/assist";
import { listConfiguredAiProviders } from "@/lib/ai/client";
import { AI_FEATURES, AI_FEATURE_LABELS, AI_HOURLY_LIMIT } from "@/lib/ai/tasks";
import { requirePermission } from "@/lib/guard";
import { getProviderDef } from "@/lib/integrations/providers";
import { loadIntegrations } from "../load";
import AiCard from "./ai-card";
import AiPreferences from "./ai-preferences";

export default async function AiSettingsPage() {
  await requirePermission("integrations:manage");
  const [providers, configured, defaultProvider, flags] = await Promise.all([
    loadIntegrations("AI"),
    listConfiguredAiProviders(),
    getDefaultProvider(),
    getAiFeatureFlags(),
  ]);
  return (
    <div className="space-y-6">
      <div>
        <Breadcrumbs items={[{ label: "Settings", href: "/admin/settings" }, { label: "AI" }]} />
        <PageHeader
          title="AI"
          description="The one place to add your AI key. Suggestions in the blog, catalog, pages and reports all use it. Keys are encrypted at rest and never shown again."
        />
      </div>

      <AiPreferences
        providers={configured.map((id) => ({ id, label: getProviderDef("AI", id)?.label ?? id }))}
        defaultProvider={defaultProvider}
        features={AI_FEATURES.map((f) => ({ id: f, label: AI_FEATURE_LABELS[f], on: flags[f] }))}
        hourlyLimit={AI_HOURLY_LIMIT}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {providers.map((p) => (
          <AiCard key={p.provider} p={p} />
        ))}
      </div>

      <Alert tone="info" title="What is sent to the AI provider">
        Only the text you are working on (a draft, a product title and attributes, a report question) and aggregated report rows. Customer names, emails, phone numbers and
        addresses are never sent. Store text is treated as data, not instructions. AI output is shown as plain text and is never applied until you click Apply or Insert.
      </Alert>
    </div>
  );
}
