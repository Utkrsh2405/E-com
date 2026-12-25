import { Alert, Card, CardBody, CardHeader, PageHeader } from "@/components/ui";
import { Breadcrumbs } from "@/components/ui/content";
import { TestButton } from "@/components/admin/settings/TestButton";
import { requirePermission } from "@/lib/guard";
import { sendTestEmail } from "@/lib/integrations/test-actions";
import { loadIntegrations } from "../load";
import ProviderCard from "../provider-card";

export default async function EmailSettingsPage() {
  const user = await requirePermission("integrations:manage");
  const providers = await loadIntegrations("EMAIL");
  const active = providers.filter((p) => p.isActive);
  const onlyConsole = active.length > 0 && active.every((p) => p.provider === "console");
  const none = active.length === 0;
  const isProd = process.env.NODE_ENV === "production";

  return (
    <div className="space-y-6">
      <div>
        <Breadcrumbs items={[{ label: "Settings", href: "/admin/settings" }, { label: "Email" }]} />
        <PageHeader
          title="Email"
          description="Transactional email for sign-in codes, invitations and password notices. Only one provider is active at a time; activating one turns the others off."
        />
      </div>

      {none && (
        <Alert tone="warning" title="No email provider is active">
          Email-code sign-in, email verification and password reset cannot deliver messages until you activate a provider.
        </Alert>
      )}
      {onlyConsole && (
        <Alert tone="warning" title="Only the developer console driver is active">
          Messages (including sign-in codes) are printed to the server console and never delivered.{" "}
          {isProd ? "The console driver is disabled in production, so nothing is sent." : "Use a real provider before going live."}
        </Alert>
      )}

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        {providers.map((p) => (
          <ProviderCard key={p.provider} p={p} />
        ))}
      </div>

      <Card>
        <CardHeader title="Send a test email" description={`Sends a message to your own address${user.email ? ` (${user.email})` : ""} using the active provider.`} />
        <CardBody>
          <TestButton action={sendTestEmail} label="Send test email" />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Deliverability tips" />
        <CardBody>
          <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted">
            <li>Send from a domain you own and verify it with your provider (SPF and DKIM records).</li>
            <li>Add a DMARC record (start with p=none and monitor reports, then tighten).</li>
            <li>Use a recognizable From name and an address like no-reply@ or accounts@ on that domain.</li>
            <li>Test with Gmail and Outlook and check spam folders; sign-in codes should arrive within seconds.</li>
            <li>API keys are encrypted at rest. Use a key restricted to sending only where your provider allows it.</li>
          </ul>
        </CardBody>
      </Card>
    </div>
  );
}
