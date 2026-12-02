import { Card, CardBody, CardHeader, PageHeader, Alert } from "@/components/ui";
import { Breadcrumbs } from "@/components/ui/content";
import { requirePermission } from "@/lib/guard";
import { db } from "@/lib/db";
import { siteUrl } from "@/lib/seo/schema";
import { isPublicSiteUrl } from "@/lib/site-url";
import { SearchConsoleSetup } from "./setup";

export default async function SearchConsolePage() {
  await requirePermission("integrations:manage");
  const row = await db.integrationConfig.findUnique({
    where: { provider_category: { provider: "google_search_console", category: "ANALYTICS" } },
    select: { isActive: true, settingsJson: true },
  });
  const s = (row?.settingsJson as Record<string, unknown> | null) ?? {};
  const base = siteUrl();
  return (
    <div className="space-y-6">
      <div>
        <Breadcrumbs items={[{ label: "Settings", href: "/admin/settings" }, { label: "Google Search Console" }]} />
        <PageHeader
          title="Google Search Console"
          description="Prove to Google that you own this site so you can see how it appears in search and submit your sitemap."
        />
      </div>
      {!isPublicSiteUrl(base) && (
        <Alert tone="warning" title="Your site address is not public">
          The site URL is {base}. Google can only verify a public https address. Set NEXT_PUBLIC_SITE_URL to your real domain first.
        </Alert>
      )}
      <SearchConsoleSetup
        siteUrl={base}
        initial={{
          isActive: row?.isActive ?? false,
          metaToken: typeof s.meta_token === "string" ? s.meta_token : "",
          htmlFile: typeof s.html_file === "string" ? s.html_file : "",
        }}
      />
      <Card>
        <CardHeader title="Search performance" />
        <CardBody>
          <p className="text-sm text-muted">
            Clicks, impressions and rankings are not shown here because this store does not read your Search Console data. Open
            Search Console to see them.
          </p>
        </CardBody>
      </Card>
    </div>
  );
}
