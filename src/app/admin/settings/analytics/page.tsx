import { Card, CardBody, PageHeader, ButtonLink } from "@/components/ui";
import { Breadcrumbs } from "@/components/ui/content";
import { StatusChip, type Status } from "@/components/admin/settings/StatusChip";
import { TestButton } from "@/components/admin/settings/TestButton";
import { requirePermission } from "@/lib/guard";
import { clarityLink, ga4Link, metaEventsLink } from "@/lib/auth/settings-validate";
import { testClarityConnection, testGa4Connection, testMetaConnection } from "@/lib/integrations/test-actions";
import { loadIntegrations, type ProviderView } from "../load";
import AdsCard from "../ads/ads-card";
import ProviderCard from "../provider-card";

function status(p: ProviderView | undefined, needsSecret: boolean): Status {
  if (!p || !p.isActive) return "off";
  const secretOk = !needsSecret || p.credentials.some((c) => c.isSet);
  return secretOk ? "connected" : "test";
}

function Section({
  p,
  chip,
  card,
  test,
  testLabel,
  href,
  hrefLabel,
}: {
  p: ProviderView;
  chip: Status;
  card: React.ReactNode;
  test: () => Promise<import("@/lib/integrations/test-actions").TestResult>;
  testLabel: string;
  href: string | null;
  hrefLabel: string;
}) {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3 px-1">
        <StatusChip status={chip} />
        {href && (
          <ButtonLink href={href} variant="ghost" size="sm" target="_blank" rel="noopener noreferrer">
            {hrefLabel}
          </ButtonLink>
        )}
      </div>
      {card}
      <Card>
        <CardBody>
          <p className="mb-3 text-[13px] text-muted">Runs a check from the server using the saved settings of {p.label}. Save changes first.</p>
          <TestButton action={test} label={testLabel} />
        </CardBody>
      </Card>
    </div>
  );
}

export default async function AnalyticsSettingsPage() {
  await requirePermission("integrations:manage");
  const [ads, analytics] = await Promise.all([loadIntegrations("ADS"), loadIntegrations("ANALYTICS")]);
  const ga4 = ads.find((p) => p.provider === "ga4");
  const meta = ads.find((p) => p.provider === "meta");
  const clarity = analytics.find((p) => p.provider === "clarity");

  return (
    <div className="space-y-6">
      <div>
        <Breadcrumbs items={[{ label: "Settings", href: "/admin/settings" }, { label: "Analytics & marketing" }]} />
        <PageHeader
          title="Analytics & marketing connections"
          description="Google Analytics 4, Meta Pixel with Conversions API, and Microsoft Clarity. Browser scripts load only after the visitor accepts marketing cookies and never when Do-Not-Track is on."
          actions={
            <ButtonLink href="/admin/settings/ads" variant="secondary" size="sm">
              Google Ads settings
            </ButtonLink>
          }
        />
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        {ga4 && (
          <Section
            p={ga4}
            chip={status(ga4, false)}
            card={<AdsCard p={ga4} />}
            test={testGa4Connection}
            testLabel="Test connection"
            href={ga4Link(ga4.settings.measurement_id ?? "")}
            hrefLabel="Open GA4"
          />
        )}
        {meta && (
          <Section
            p={meta}
            chip={meta.settings.test_event_code && meta.isActive ? "test" : status(meta, false)}
            card={<AdsCard p={meta} />}
            test={testMetaConnection}
            testLabel="Send test event"
            href={metaEventsLink(meta.settings.pixel_id ?? "")}
            hrefLabel="Open Events Manager"
          />
        )}
        {clarity && (
          <Section
            p={clarity}
            chip={status(clarity, false)}
            card={<ProviderCard p={clarity} />}
            test={testClarityConnection}
            testLabel="Test connection"
            href={clarityLink(clarity.settings.project_id ?? "")}
            hrefLabel="Open Clarity"
          />
        )}
      </div>
    </div>
  );
}
