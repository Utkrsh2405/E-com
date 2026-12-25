import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getReviews, REVIEWS_PAGE_SIZE } from "@/lib/reviews/data";
import { clientIp, limitBy } from "@/lib/rate-limit";
import { withApiTiming } from "@/lib/speed/timing";

const schema = z.object({
  productId: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
  page: z.coerce.number().int().min(1).max(200).default(1),
});

/** GET /api/reviews?productId=&page= -> approved reviews (public, rate-limited). Plain text only. */
export const GET = withApiTiming("GET /api/reviews", async (req: Request) => {
  if (!(await limitBy("reviews:list", clientIp(await headers()), 120, 60))) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }
  const url = new URL(req.url);
  const parsed = schema.safeParse({ productId: url.searchParams.get("productId"), page: url.searchParams.get("page") ?? 1 });
  if (!parsed.success) return NextResponse.json({ error: "bad_request" }, { status: 400 });
  const reviews = await getReviews(parsed.data.productId, parsed.data.page);
  return NextResponse.json({ reviews, hasMore: reviews.length === REVIEWS_PAGE_SIZE }, { headers: { "Cache-Control": "public, max-age=60, s-maxage=60" } });
});
