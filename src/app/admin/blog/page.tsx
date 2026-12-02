import Link from "next/link";
import { Button, ButtonLink, EmptyState, Input, PageHeader, Pagination, SegmentedControl, Select } from "@/components/ui";
import { requirePermission } from "@/lib/guard";
import { ADMIN_SORTS, listPosts, listTaxonomy, statusCounts, type AdminSort, type AdminStatusFilter } from "@/lib/blog/queries";
import { effectiveStatus } from "@/lib/blog/visibility";
import PostTable, { type PostRow } from "./_components/PostTable";

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const STATUSES: AdminStatusFilter[] = ["ALL", "PUBLISHED", "SCHEDULED", "DRAFT"];
const LABEL: Record<AdminStatusFilter, string> = { ALL: "All", PUBLISHED: "Published", SCHEDULED: "Scheduled", DRAFT: "Drafts" };
const fmt = (d: Date | null) => (d ? d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }) : "");

export default async function AdminBlogPage({ searchParams }: { searchParams: Promise<SP> }) {
  await requirePermission("pages:write");
  const sp = await searchParams;
  const q = one(sp.q).slice(0, 100);
  const status = (STATUSES as string[]).includes(one(sp.status)) ? (one(sp.status) as AdminStatusFilter) : "ALL";
  const category = one(sp.category).slice(0, 60);
  const sort = ((ADMIN_SORTS as readonly string[]).includes(one(sp.sort)) ? one(sp.sort) : "newest") as AdminSort;
  const pageNum = Math.max(1, parseInt(one(sp.page), 10) || 1);

  const [{ rows, total, page, pageCount }, counts, tax] = await Promise.all([
    listPosts({ q, status, category: category || undefined, sort, page: pageNum }),
    statusCounts(),
    listTaxonomy(),
  ]);

  const href = (over: Record<string, string | number | undefined>) => {
    const p = new URLSearchParams();
    const merged: Record<string, string | number | undefined> = { q, status: status === "ALL" ? undefined : status, category, sort: sort === "newest" ? undefined : sort, ...over };
    for (const [k, v] of Object.entries(merged)) if (v !== undefined && v !== "" && !(k === "page" && v === 1)) p.set(k, String(v));
    const s = p.toString();
    return `/admin/blog${s ? `?${s}` : ""}`;
  };

  const now = new Date();
  const dto: PostRow[] = rows.map((r) => {
    const eff = effectiveStatus(r, now);
    const basics = [!!(r.seoTitle || r.title), !!r.seoDescription, !!r.featuredImage, r.seoKeywords.length > 0].filter(Boolean).length;
    return {
      id: r.id,
      title: r.title,
      slug: r.slug,
      status: eff,
      date: eff === "DRAFT" ? "" : fmt(r.publishedAt),
      updated: fmt(r.updatedAt),
      image: r.featuredImage,
      category: r.category,
      author: r.authorName,
      minutes: r.readingMinutes,
      noindex: r.noindex,
      seo: basics >= 4 ? "good" : basics >= 2 ? "warn" : "bad",
      seoTip: `${basics}/4 SEO basics set (title, description, image, keywords)`,
    };
  });

  const filtered = !!(q || category || status !== "ALL");
  const toggleSort = (asc: AdminSort, desc: AdminSort) => href({ sort: sort === desc ? asc : desc, page: 1 });

  return (
    <div>
      <PageHeader
        title="Blog"
        description={`${counts.ALL} post${counts.ALL === 1 ? "" : "s"}. Write, schedule and optimise articles for search.`}
        actions={<ButtonLink href="/admin/blog/new" variant="primary">New post</ButtonLink>}
      />

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <SegmentedControl
          label="Filter by status"
          items={STATUSES.map((s) => ({ label: `${LABEL[s]} (${counts[s]})`, href: href({ status: s === "ALL" ? undefined : s, page: 1 }), active: status === s }))}
        />
        <form method="get" action="/admin/blog" className="flex flex-wrap items-center gap-2">
          {status !== "ALL" && <input type="hidden" name="status" value={status} />}
          {sort !== "newest" && <input type="hidden" name="sort" value={sort} />}
          <Input type="search" name="q" defaultValue={q} placeholder="Search title, slug, tag" aria-label="Search posts" className="h-9 w-full sm:w-56" />
          <Select name="category" defaultValue={category} aria-label="Category" className="h-9 w-full sm:w-44">
            <option value="">All categories</option>
            {tax.categories.map((c) => (
              <option key={c.name} value={c.name}>{c.name} ({c.count})</option>
            ))}
          </Select>
          <Button type="submit" variant="secondary" size="sm">Apply</Button>
          {filtered && <Link href="/admin/blog" className="text-[13px] text-accent underline">Clear</Link>}
        </form>
      </div>

      {dto.length ? (
        <>
          <PostTable
            rows={dto}
            sort={sort}
            sortLinks={{ title: toggleSort("title", "title"), date: toggleSort("oldest", "newest") }}
          />
          <Pagination
            summary={`${total} post${total === 1 ? "" : "s"} - page ${page} of ${pageCount}`}
            prevHref={page > 1 ? href({ page: page - 1 }) : null}
            nextHref={page < pageCount ? href({ page: page + 1 }) : null}
          />
        </>
      ) : (
        <EmptyState
          title={filtered ? "No posts match" : "No posts yet"}
          description={filtered ? "Try a different search or clear the filters." : "Create your first post to get started."}
          action={filtered ? <Link href="/admin/blog" className="text-sm text-accent underline">Clear filters</Link> : <ButtonLink href="/admin/blog/new" variant="primary">New post</ButtonLink>}
        />
      )}
    </div>
  );
}
