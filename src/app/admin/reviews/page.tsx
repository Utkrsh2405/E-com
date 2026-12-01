import { ButtonLink, EmptyState, PageHeader, Pagination, SegmentedControl } from "@/components/ui";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/guard";
import { ADMIN_PAGE_SIZE, parseReviewQuery, reviewQueryString, REVIEW_STATUS_FILTERS } from "@/lib/reviews/admin-params";
import { reviewSelect, reviewWhere } from "@/lib/reviews/admin-query";
import { ReviewsTable, type ReviewRow } from "./ReviewsTable";

export const metadata = { title: "Reviews" };

export default async function ReviewsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requirePermission("reviews:moderate");
  const q = parseReviewQuery(await searchParams);
  const where = reviewWhere(q);
  const [rows, total, counts] = await Promise.all([
    db.productReview.findMany({ where, orderBy: { createdAt: "desc" }, skip: (q.page - 1) * ADMIN_PAGE_SIZE, take: ADMIN_PAGE_SIZE, select: reviewSelect }),
    db.productReview.count({ where }),
    db.productReview.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);
  const count = (s: string) => counts.find((c) => c.status === s)?._count._all ?? 0;
  const pages = Math.max(1, Math.ceil(total / ADMIN_PAGE_SIZE));
  const dto: ReviewRow[] = rows.map((r) => ({
    id: r.id,
    productId: r.productId,
    productTitle: r.product.title,
    productSlug: r.product.slug,
    authorName: r.authorName,
    rating: r.rating,
    title: r.title,
    body: r.body,
    status: r.status,
    verifiedPurchase: r.verifiedPurchase,
    reply: r.reply,
    createdAt: r.createdAt.toISOString(),
  }));
  const exportHref = `/admin/reviews/export${reviewQueryString({ ...q, page: 1 })}`;
  const tabLabel = (s: (typeof REVIEW_STATUS_FILTERS)[number]) =>
    s === "ALL" ? `All (${count("PENDING") + count("APPROVED") + count("REJECTED")})` : `${s[0]}${s.slice(1).toLowerCase()} (${count(s)})`;

  return (
    <div>
      <PageHeader
        title="Reviews"
        description="Approve, reject or reply to customer reviews. Only approved reviews appear on the storefront and in rich results."
        actions={<ButtonLink href={exportHref} variant="secondary" prefetch={false}>Export CSV</ButtonLink>}
      />
      <SegmentedControl items={REVIEW_STATUS_FILTERS.map((s) => ({ label: tabLabel(s), href: `/admin/reviews${reviewQueryString({ ...q, status: s, page: 1 })}`, active: q.status === s }))} />
      <form method="get" className="my-4 flex flex-wrap items-end gap-2" role="search">
        {q.status !== "PENDING" && <input type="hidden" name="status" value={q.status} />}
        {q.productId && <input type="hidden" name="product" value={q.productId} />}
        <label className="text-xs text-muted">
          Search
          <input name="q" defaultValue={q.q} maxLength={100} placeholder="Text, author or product" className="mt-1 block h-9 w-64 rounded-lg border border-border-strong bg-surface px-3 text-sm" />
        </label>
        <label className="text-xs text-muted">
          Rating
          <select name="rating" defaultValue={q.rating ?? ""} className="mt-1 block h-9 rounded-lg border border-border-strong bg-surface px-2 text-sm">
            <option value="">Any</option>
            {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} stars</option>)}
          </select>
        </label>
        <button type="submit" className="h-9 rounded-lg border border-border-strong bg-surface px-3 text-sm font-medium hover:bg-surface-muted">Filter</button>
        {(q.q || q.rating || q.productId) && <a href={`/admin/reviews${reviewQueryString({ status: q.status })}`} className="h-9 content-center text-sm text-accent underline">Clear</a>}
      </form>
      {dto.length === 0 ? (
        <EmptyState title={q.status === "PENDING" && !q.q ? "No reviews awaiting moderation" : "No reviews match"} description="New customer reviews appear here for approval." />
      ) : (
        <>
          <ReviewsTable key={`${q.status}${q.rating}${q.q}${q.page}`} rows={dto} />
          <Pagination
            prevHref={q.page > 1 ? `/admin/reviews${reviewQueryString({ ...q, page: q.page - 1 })}` : null}
            nextHref={q.page < pages ? `/admin/reviews${reviewQueryString({ ...q, page: q.page + 1 })}` : null}
            summary={`Page ${q.page} of ${pages} · ${total.toLocaleString("en-IN")} review${total === 1 ? "" : "s"}`}
          />
        </>
      )}
    </div>
  );
}
