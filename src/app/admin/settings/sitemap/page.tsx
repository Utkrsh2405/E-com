import { Alert, Card, CardBody, CardHeader, PageHeader, StatCard } from "@/components/ui";
import { requireAny } from "@/lib/site/guard-any";
import { renderUrlset, validateEntries } from "@/lib/site/sitemap-build";
import { computeSitemapPlan } from "@/lib/site/sitemap-data";
import { SitemapForm } from "./sitemap-form";

export default async function SitemapSettingsPage() {
  await requireAny("settings:manage", "seo:write");
  const plan = await computeSitemapPlan();
  const warnings = validateEntries(plan.entries, plan.config.splitSize);
  const preview = renderUrlset(plan.entries.slice(0, 200), plan.config.imageSitemap);
  return (
    <div>
      <PageHeader title="Sitemap" description="Control what search engines see at /sitemap.xml. Changes to products, collections, blog and pages refresh it automatically." />
      <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatCard label="URLs in sitemap" value={String(plan.entries.length)} />
        <StatCard label="Files" value={plan.layout.mode === "index" ? `${plan.layout.chunks} + index` : "1"} />
        <StatCard label="Skipped" value={String(plan.skipped.reduce((n, s) => n + s.count, 0))} />
      </div>
      {warnings.map((w) => (
        <Alert key={w} tone="warning" className="mb-3">{w}</Alert>
      ))}
      {plan.skipped.length ? (
        <p className="mb-4 text-xs text-muted">Skipped: {plan.skipped.map((s) => `${s.count} ${s.reason}`).join(", ")}.</p>
      ) : null}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,28rem)]">
        <SitemapForm initial={plan.config} counts={plan.counts} />
        <Card className="self-start">
          <CardHeader title="XML preview" description={`First ${Math.min(200, plan.entries.length)} of ${plan.entries.length} URLs`} />
          <CardBody>
            <pre className="max-h-[36rem] overflow-auto rounded-md bg-surface-muted p-3 text-[11px] leading-relaxed" tabIndex={0} aria-label="Sitemap XML preview">
              {preview}
            </pre>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
