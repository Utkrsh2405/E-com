import Link from "next/link";
import { auth } from "@/auth";
import { Icon } from "@/components/admin/icons";
import { NAV_GROUPS } from "@/components/admin/nav";
import { SetupGuide } from "@/components/admin/onboarding/SetupGuide";
import { Alert, PageHeader } from "@/components/ui";
import { getSiteUrl, isPublicSiteUrl } from "@/lib/site-url";
import { getRequestOrigin } from "@/lib/request-origin";

const QUICK = ["/admin/products", "/admin/orders", "/admin/collections", "/admin/media", "/admin/pages", "/admin/seo", "/admin/reports", "/admin/settings/payments"];

export default async function AdminHome() {
  const session = await auth();
  const perms = session?.user?.permissions ?? [];
  const name = session?.user?.name?.split(" ")[0] || session?.user?.email?.split("@")[0] || "there";
  const items = NAV_GROUPS.flatMap((g) => g.items).filter(
    (i) => QUICK.includes(i.href) && (!i.permission || perms.includes(i.permission)),
  );
  // Live site, but the configured site address is still localhost: sitemap, search-engine links and emails would be wrong.
  const origin = await getRequestOrigin();
  const addressMissing = isPublicSiteUrl(origin) && !isPublicSiteUrl(getSiteUrl());
  return (
    <div>
      <PageHeader title={`Welcome back, ${name}`} description="Pick up where you left off. Jump into a section below or use the menu." />
      {addressMissing && (
        <div className="mb-6">
          <Alert tone="warning" title="Set your site address">
            This site is live at {origin}, but its configured address is still {getSiteUrl()}. Your sitemap, Google links and some emails would point
            there. In Vercel, add the variable <code>NEXT_PUBLIC_SITE_URL</code> with the value <code>{origin}</code> (or your custom domain), then redeploy.
          </Alert>
        </div>
      )}
      <div className="mb-6">
        <SetupGuide />
      </div>
      {items.length === 0 ? (
        <p className="text-sm text-muted">Your role has no admin sections assigned yet.</p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((i) => (
            <li key={i.href}>
              <Link
                href={i.href}
                className="group flex h-full items-start gap-4 rounded-xl border border-border bg-surface p-5 transition-colors hover:border-border-strong hover:bg-surface-muted"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
                  <Icon name={i.icon} className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold text-text">{i.label}</span>
                  <span className="mt-0.5 block text-[13px] text-muted">{i.description}</span>
                </span>
                <Icon name="arrow" className="mt-1 h-4 w-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
