// Pure: admin review queue filters from the URL (never throws).
export const REVIEW_STATUS_FILTERS = ["PENDING", "APPROVED", "REJECTED", "ALL"] as const;
export type ReviewStatusFilter = (typeof REVIEW_STATUS_FILTERS)[number];
export const ADMIN_PAGE_SIZE = 25;

export type ReviewQuery = { status: ReviewStatusFilter; rating: number | null; q: string; productId: string; page: number };
type Raw = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export function parseReviewQuery(sp: Raw): ReviewQuery {
  const s = one(sp.status).toUpperCase();
  const status = (REVIEW_STATUS_FILTERS as readonly string[]).includes(s) ? (s as ReviewStatusFilter) : "PENDING";
  const r = parseInt(one(sp.rating), 10);
  const page = parseInt(one(sp.page), 10);
  const productId = one(sp.product);
  return {
    status,
    rating: r >= 1 && r <= 5 ? r : null,
    q: one(sp.q).replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 100),
    productId: /^[A-Za-z0-9_-]{1,64}$/.test(productId) ? productId : "",
    page: Number.isFinite(page) ? Math.min(Math.max(page, 1), 10_000) : 1,
  };
}

export function reviewQueryString(q: Partial<ReviewQuery>): string {
  const u = new URLSearchParams();
  if (q.status && q.status !== "PENDING") u.set("status", q.status);
  if (q.rating) u.set("rating", String(q.rating));
  if (q.q) u.set("q", q.q);
  if (q.productId) u.set("product", q.productId);
  if (q.page && q.page > 1) u.set("page", String(q.page));
  const s = u.toString();
  return s ? `?${s}` : "";
}

export const BULK_ACTIONS = ["approve", "reject", "delete"] as const;
export type BulkAction = (typeof BULK_ACTIONS)[number];
export const MAX_BULK = 100;
