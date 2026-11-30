import { db } from "@/lib/db";
import { audit, ForbiddenError, requirePermission } from "@/lib/guard";
import { parseReviewQuery } from "@/lib/reviews/admin-params";
import { reviewSelect, reviewWhere } from "@/lib/reviews/admin-query";
import { csvCell } from "@/lib/reviews/validate";

const MAX_ROWS = 20_000;

/** GET /admin/reviews/export?status=&rating=&q=&product= -> CSV (formula-injection safe). Requires reviews:moderate. */
export async function GET(req: Request) {
  let user;
  try {
    user = await requirePermission("reviews:moderate");
  } catch (e) {
    return new Response(e instanceof ForbiddenError ? "Forbidden" : "Error", { status: e instanceof ForbiddenError ? 403 : 500 });
  }
  const url = new URL(req.url);
  const q = parseReviewQuery(Object.fromEntries(url.searchParams));
  const rows = await db.productReview.findMany({ where: reviewWhere(q), orderBy: { createdAt: "desc" }, take: MAX_ROWS, select: reviewSelect });
  const head = ["id", "created_at", "status", "rating", "verified_purchase", "author", "title", "body", "reply", "product", "product_slug"];
  const lines = [head.join(",")];
  for (const r of rows) {
    lines.push([r.id, r.createdAt.toISOString(), r.status, r.rating, r.verifiedPurchase, r.authorName, r.title, r.body, r.reply, r.product.title, r.product.slug].map(csvCell).join(","));
  }
  await audit(user.id, "review.export", undefined, { rows: rows.length });
  return new Response("﻿" + lines.join("\r\n") + "\r\n", {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="reviews-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
