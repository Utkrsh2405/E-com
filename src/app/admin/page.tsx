import Link from "next/link";
import { Suspense } from "react";
import { auth } from "@/auth";
import { Icon } from "@/components/admin/icons";
import { NAV_GROUPS } from "@/components/admin/nav";
import { StoreSnapshot, StoreSnapshotSkeleton } from "@/components/admin/home/StoreSnapshot";
import { SetupGuide } from "@/components/admin/onboarding/SetupGuide";
import { Alert, PageHeader } from "@/components/ui";
import { getSiteUrl, isPublicSiteUrl } from "@/lib/site-url";
import { getRequestOrigin } from "@/lib/request-origin";

const QUICK = ["/admin/products", "/admin/orders", "/admin/collections", "/admin/media", "/admin/pages", "/admin/seo", "/admin/reports", "/admin/settings/payments"];

async function AdminHomeContent() {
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
      <PageHeader title={`Welcome back, ${name}`} description="Here is what needs your attention today." />
      {addressMissing && (
        <div className="mb-6">
          <Alert tone="warning" title="Set your site address">
            This site is live at {origin}, but its configured address is still {getSiteUrl()}. Your sitemap, Google links and some emails would point
            there. In Vercel, add the variable <code>NEXT_PUBLIC_SITE_URL</code> with the value <code>{origin}</code> (or your custom domain), then redeploy.
          </Alert>
        </div>
      )}
      <div className="mb-6">
        <Suspense fallback={<StoreSnapshotSkeleton />}>
          <StoreSnapshot permissions={perms} />
        </Suspense>
      </div>
      <Suspense fallback={null}>
        <div className="mb-8 empty:hidden">
          <SetupGuide />
        </div>
      </Suspense>
      {items.length === 0 ? (
        <p className="text-sm text-muted">Your role has no admin sections assigned yet.</p>
      ) : (
        <>
        <h2 className="mb-3 text-[15px] font-semibold text-text">Go to</h2>
        <ul className="grid grid-cols-1 gap-3 sm:gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((i) => (
            <li key={i.href}>
              <Link
                href={i.href}
                className="group flex h-full items-start gap-4 rounded-xl border border-border bg-surface p-5 shadow-card transition hover:border-border-strong hover:shadow-float"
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
        </>
      )}
    </div>
  );
}

export default function AdminHome() {
  return (
    <Suspense fallback={<StoreSnapshotSkeleton />}>
      <AdminHomeContent />
    </Suspense>
  );
}
