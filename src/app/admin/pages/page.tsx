import { Suspense } from "react";
import Link from "next/link";
import { Badge, ButtonLink, PageHeader } from "@/components/ui";
import { NewPageButton } from "@/components/admin/page-editor/simple/NewPageDialog";
import { PageCardMenu } from "@/components/admin/page-editor/simple/PageCardMenu";
import { PageThumb } from "@/components/admin/page-editor/simple/PageThumb";
import { timeAgo } from "@/components/admin/page-editor/simple/diff";
import { pageStatus } from "@/components/admin/page-editor/simple/status";
import { requirePermission } from "@/lib/guard";
import { listPages, type PageListItem } from "@/lib/pages/queries";
import { CreateHomeButton } from "./new-page-form";

function PageCard({ p }: { p: PageListItem }) {
  const isHome = p.type === "HOME";
  const st = pageStatus(p.isPublished, p.hasDraft, false);
  const url = isHome ? "/" : `/pages/${p.slug}`;
  const name = isHome ? "Home page" : (p.slug ?? "").replace(/-/g, " ");
  return (
    <li className="flex flex-col overflow-hidden rounded-xl border border-border bg-surface shadow-sm transition-shadow hover:shadow-md">
      <Link href={`/admin/pages/${p.id}`} tabIndex={-1} aria-hidden="true" className="block">
        <PageThumb seed={p.id} home={isHome} live={p.isPublished} />
      </Link>
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="min-w-0">
          <div className="flex items-start justify-between gap-2">
            <h2 className="truncate text-base font-semibold capitalize text-text">{name}</h2>
            <Badge tone={st.tone} className="shrink-0">
              {st.label}
            </Badge>
          </div>
          <p className="mt-0.5 truncate text-xs text-muted">
            <span className="font-mono">{url}</span> · Updated {timeAgo(p.updatedAt.toISOString())}
          </p>
        </div>
        <div className="mt-auto flex items-center gap-2">
          <ButtonLink href={`/admin/pages/${p.id}`} variant="primary" className="flex-1">
            Edit page
          </ButtonLink>
          {p.isPublished && (
            <ButtonLink href={url} target="_blank" rel="noopener noreferrer" variant="secondary">
              View
            </ButtonLink>
          )}
          <PageCardMenu id={p.id} url={url} published={p.isPublished} name={name} />
        </div>
      </div>
    </li>
  );
}

function PagesSkeleton() {
  return (
    <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-label="Loading pages">
      {[0, 1, 2].map((i) => (
        <li key={i} className="overflow-hidden rounded-xl border border-border bg-surface motion-safe:animate-pulse">
          <div className="aspect-[16/9] bg-surface-muted" />
          <div className="space-y-3 p-4">
            <div className="h-4 w-1/2 rounded bg-surface-muted" />
            <div className="h-3 w-2/3 rounded bg-surface-muted" />
            <div className="h-10 rounded-lg bg-surface-muted" />
          </div>
        </li>
      ))}
    </ul>
  );
}

async function PagesGrid() {
  const pages = await listPages();
  const home = pages.find((p) => p.type === "HOME");
  const custom = pages.filter((p) => p.type === "CUSTOM_PAGE" && !p.slug?.startsWith("__"));
  return (
    <>
      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {home ? (
          <PageCard p={home} />
        ) : (
          <li className="flex flex-col gap-3 rounded-xl border border-dashed border-border-strong bg-surface p-5">
            <h2 className="text-base font-semibold text-text">Home page</h2>
            <p className="text-sm text-muted">Your shop is showing the standard banner. Create a home page to design it yourself.</p>
            <div className="mt-auto">
              <CreateHomeButton />
            </div>
          </li>
        )}
        {custom.map((p) => (
          <PageCard key={p.id} p={p} />
        ))}
      </ul>
      {!custom.length && (
        <div className="mt-6 rounded-xl border border-dashed border-border-strong bg-surface px-6 py-10 text-center">
          <h2 className="text-base font-semibold text-text">Add more pages</h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted">Make pages like About us, Contact or Shipping. You can start from a ready-made design.</p>
          <div className="mt-4 flex justify-center">
            <NewPageButton />
          </div>
        </div>
      )}
    </>
  );
}

export default async function PagesAdmin() {
  await requirePermission("pages:write");
  return (
    <div>
      <PageHeader title="Pages" description="Change how your home page and other pages look. Nothing goes live until you press Publish." actions={<NewPageButton />} />
      <Suspense fallback={<PagesSkeleton />}>
        <PagesGrid />
      </Suspense>
    </div>
  );
}
