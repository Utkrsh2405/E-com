import Link from "next/link";
import { Card, CardBody, CardHeader, PageHeader } from "@/components/ui";
import { requirePermission } from "@/lib/guard";
import { readRobotsBody, readSeoDefaults } from "@/lib/seo/data";
import { DEFAULT_ROBOTS_BODY } from "@/lib/seo/schema";
import { DefaultsForm, RobotsForm } from "./seo-forms";

export default async function SeoPage() {
  await requirePermission("seo:write");
  const [d, robots] = await Promise.all([readSeoDefaults(), readRobotsBody()]);
  return (
    <div>
      <PageHeader title="SEO" description="Site-wide search defaults and crawler rules." />
      <nav aria-label="SEO tools" className="mb-6 flex max-w-3xl flex-wrap gap-2 text-sm">
        {[
          ["/admin/settings/sitemap", "Sitemap and IndexNow"],
          ["/admin/settings/llms", "llms.txt"],
          ["/admin/seo/404", "404 monitor"],
          ["/admin/redirects", "Redirects"],
        ].map(([href, label]) => (
          <Link key={href} href={href} className="rounded-md border border-border px-3 py-1.5 hover:bg-surface-muted">
            {label}
          </Link>
        ))}
      </nav>
      <div className="max-w-3xl space-y-6">
        <Card>
          <CardHeader title="Site-wide defaults" description="Used when a page does not set its own metadata." />
          <CardBody>
            <DefaultsForm
              initial={{
                siteName: d.siteName ?? "",
                defaultOgImage: d.defaultOgImage ?? "",
                orgName: d.orgName ?? "",
                orgLogo: d.orgLogo ?? "",
                sameAs: d.sameAs.join("\n"),
              }}
            />
          </CardBody>
        </Card>
        <Card>
          <CardHeader
            title="robots.txt"
            description="Served at /robots.txt. Only standard directives are accepted. Sitemap is added automatically if you omit it."
          />
          <CardBody>
            <RobotsForm initial={robots ?? DEFAULT_ROBOTS_BODY} />
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
