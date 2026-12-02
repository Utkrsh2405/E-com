import Link from "next/link";
import { redirect } from "next/navigation";
import { Markdown } from "@/components/blocks/markdown";
import { Alert, Card, CardHeader, EmptyState, PageHeader, ButtonLink } from "@/components/ui";
import { listConfiguredAiProviders } from "@/lib/ai/agent";
import { getDefaultProvider } from "@/lib/ai/assist";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/guard";
import { getProviderDef } from "@/lib/integrations/providers";
import AiForm from "./ai-form";

export default async function AiReportsPage() {
  try {
    await requirePermission("reports:read");
  } catch {
    redirect("/admin");
  }
  const [configured, defaultProvider, history] = await Promise.all([
    listConfiguredAiProviders(),
    getDefaultProvider(),
    db.aiReportHistory.findMany({ orderBy: { createdAt: "desc" }, take: 20 }),
  ]);
  const providers = configured.map((id) => ({ id, label: getProviderDef("AI", id)?.label ?? id }));

  return (
    <div>
      <PageHeader
        title="AI reports"
        description="The assistant can only run read-only reporting queries. Generated text may be inaccurate; verify important numbers."
        actions={
          <>
            <ButtonLink href="/admin/settings/ai" variant="ghost">AI settings</ButtonLink>
            <ButtonLink href="/admin/reports" variant="secondary">Report builder</ButtonLink>
          </>
        }
      />
      <div className="space-y-6">
        {providers.length ? (
          <AiForm providers={providers} defaultProvider={defaultProvider} />
        ) : (
          <Alert tone="warning" title="No AI provider is configured">
            <Link href="/admin/settings/ai" className="underline">
              Add an API key in Settings &gt; AI
            </Link>{" "}
            to start generating reports.
          </Alert>
        )}
        <Card>
          <CardHeader title="History" description="Your 20 most recent reports." />
          {history.length === 0 ? (
            <div className="p-5">
              <EmptyState title="No reports yet" description="Generated reports are saved here." />
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {history.map((h) => (
                <li key={h.id} className="px-5 py-3 text-sm">
                  <details className="group">
                    <summary className="cursor-pointer rounded focus-visible:outline-2 focus-visible:outline-ring">
                      <span className="text-muted">
                        {h.createdAt.toISOString().slice(0, 16).replace("T", " ")} UTC · {h.provider} ·{" "}
                      </span>
                      <span className="text-text">{h.prompt.slice(0, 120)}</span>
                    </summary>
                    <Markdown source={h.output} className="mt-3 space-y-3 rounded-lg bg-surface-muted p-4" />
                  </details>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
