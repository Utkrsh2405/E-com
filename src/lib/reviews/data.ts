import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/lib/db";
import { aggregateRatings, type RatingSummary } from "./validate";

export const REVIEWS_PAGE_SIZE = 8;
export const reviewsTag = (productId: string) => `reviews:${productId}`;

export type PublicReview = {
  id: string;
  authorName: string;
  rating: number;
  title: string | null;
  body: string;
  verifiedPurchase: boolean;
  reply: string | null;
  createdAt: string;
};

const EMPTY: RatingSummary = { count: 0, average: 0, distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } };

/** Approved-review summary for one product (tolerates a missing table). */
export async function getReviewSummary(productId: string): Promise<RatingSummary> {
  "use cache";
  cacheTag(reviewsTag(productId));
  cacheLife("minutes");
  try {
    const groups = await db.productReview.groupBy({ by: ["rating"], where: { productId, status: "APPROVED" }, _count: { _all: true } });
    const ratings: number[] = [];
    for (const g of groups) for (let i = 0; i < g._count._all; i++) ratings.push(g.rating);
    return aggregateRatings(ratings);
  } catch {
    return EMPTY;
  }
}

/** Ratings for many products (cards / listings): one grouped query, cached. */
export async function getRatingsForProducts(): Promise<Record<string, { avg: number; count: number }>> {
  "use cache";
  cacheTag("reviews");
  cacheLife("minutes");
  try {
    const rows = await db.productReview.groupBy({ by: ["productId"], where: { status: "APPROVED" }, _avg: { rating: true }, _count: { _all: true } });
    const out: Record<string, { avg: number; count: number }> = {};
    for (const r of rows) out[r.productId] = { avg: Math.round((r._avg.rating ?? 0) * 10) / 10, count: r._count._all };
    return out;
  } catch {
    return {};
  }
}

export async function getReviews(productId: string, page: number): Promise<PublicReview[]> {
  "use cache";
  cacheTag(reviewsTag(productId));
  cacheLife("minutes");
  const p = Math.min(Math.max(Math.trunc(page) || 1, 1), 200);
  try {
    const rows = await db.productReview.findMany({
      where: { productId, status: "APPROVED" },
      orderBy: { createdAt: "desc" },
      skip: (p - 1) * REVIEWS_PAGE_SIZE,
      take: REVIEWS_PAGE_SIZE,
      select: { id: true, authorName: true, rating: true, title: true, body: true, verifiedPurchase: true, reply: true, createdAt: true },
    });
    return rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() }));
  } catch {
    return [];
  }
}
