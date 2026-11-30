import { db } from "@/lib/db";
import { buildRows, type FeedRow } from "./format";

const PAGE_SIZE = 500;

export function feedConfig() {
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/+$/, "");
  const brand = process.env.NEXT_PUBLIC_STORE_NAME || "Store";
  return { siteUrl, brand };
}

/** Async generator over feed rows using cursor pagination (500 products per page). */
export async function* iterateFeedRows(): AsyncGenerator<FeedRow[]> {
  const { siteUrl, brand } = feedConfig();
  let cursor: string | undefined;
  for (;;) {
    const products = await db.product.findMany({
      // keyset pagination: survives the cursor row being deleted/archived mid-stream
      where: cursor ? { status: "ACTIVE", id: { gt: cursor } } : { status: "ACTIVE" },
      orderBy: { id: "asc" },
      take: PAGE_SIZE,
      select: {
        id: true,
        title: true,
        slug: true,
        description: true,
        media: { orderBy: { position: "asc" }, select: { media: { select: { url: true } } } },
        variants: {
          orderBy: { sku: "asc" },
          select: { sku: true, title: true, pricePaise: true, comparePaise: true, stock: true, attributes: true },
        },
      },
    });
    if (products.length === 0) return;
    const rows = products.flatMap((p) =>
      buildRows(
        { id: p.id, title: p.title, slug: p.slug, description: p.description, mediaUrls: p.media.map((m) => m.media.url) },
        p.variants,
        { siteUrl, brand },
      ),
    );
    if (rows.length) yield rows;
    if (products.length < PAGE_SIZE) return;
    cursor = products[products.length - 1].id;
  }
}
