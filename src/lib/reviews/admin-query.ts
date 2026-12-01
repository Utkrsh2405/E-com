import type { Prisma } from "@/generated/prisma/client";
import type { ReviewQuery } from "./admin-params";

export function reviewWhere(q: ReviewQuery): Prisma.ProductReviewWhereInput {
  const and: Prisma.ProductReviewWhereInput[] = [];
  if (q.status !== "ALL") and.push({ status: q.status });
  if (q.rating) and.push({ rating: q.rating });
  if (q.productId) and.push({ productId: q.productId });
  if (q.q) {
    and.push({
      OR: [
        { body: { contains: q.q, mode: "insensitive" } },
        { title: { contains: q.q, mode: "insensitive" } },
        { authorName: { contains: q.q, mode: "insensitive" } },
        { product: { title: { contains: q.q, mode: "insensitive" } } },
      ],
    });
  }
  return and.length ? { AND: and } : {};
}

export const reviewSelect = {
  id: true,
  productId: true,
  authorName: true,
  rating: true,
  title: true,
  body: true,
  status: true,
  verifiedPurchase: true,
  reply: true,
  createdAt: true,
  product: { select: { title: true, slug: true } },
} satisfies Prisma.ProductReviewSelect;
