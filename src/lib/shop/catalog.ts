// Server-side catalog loaders. The expensive, shopper-independent reads are cached ('use cache'); market pricing
// and filtering happen per request in memory (catalog is capped at MAX_PRODUCTS active products).
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/lib/db";
import { getRatingsForProducts } from "@/lib/reviews/data";
import type { CatalogProduct } from "./catalog-engine";
import { parseOptions } from "./options";
import { priceVariant, type ShopPricing } from "./pricing";

const MAX_PRODUCTS = 3000;

type RawCandidate = {
  id: string;
  title: string;
  slug: string;
  vendor: string | null;
  productType: string | null;
  tags: string[];
  createdAt: number;
  description: string;
  options: unknown;
  trackInventory: boolean;
  images: { url: string; alt: string | null; width: number | null; height: number | null }[];
  variants: {
    id: string;
    pricePaise: number;
    comparePaise: number | null;
    stock: number;
    allowBackorder: boolean;
    option1: string | null;
    option2: string | null;
    option3: string | null;
  }[];
};

export async function getCatalogCandidates(): Promise<RawCandidate[]> {
  "use cache";
  cacheTag("products", "catalog");
  cacheLife("minutes");
  const rows = await db.product.findMany({
    where: { status: "ACTIVE" },
    orderBy: { createdAt: "desc" },
    take: MAX_PRODUCTS,
    select: {
      id: true,
      title: true,
      slug: true,
      vendor: true,
      productType: true,
      tags: true,
      createdAt: true,
      description: true,
      options: true,
      trackInventory: true,
      media: { orderBy: { position: "asc" }, take: 2, select: { media: { select: { url: true, altText: true, width: true, height: true } } } },
      variants: {
        orderBy: [{ position: "asc" }, { pricePaise: "asc" }],
        select: { id: true, pricePaise: true, comparePaise: true, stock: true, allowBackorder: true, option1: true, option2: true, option3: true },
      },
    },
  });
  return rows.map((p) => ({
    id: p.id,
    title: p.title,
    slug: p.slug,
    vendor: p.vendor,
    productType: p.productType,
    tags: p.tags,
    createdAt: p.createdAt.getTime(),
    description: (p.description ?? "").slice(0, 400),
    options: p.options,
    trackInventory: p.trackInventory,
    images: p.media.map((m) => ({ url: m.media.url, alt: m.media.altText, width: m.media.width, height: m.media.height })),
    variants: p.variants,
  }));
}

/** variantId -> units sold in the last 180 days (paid/fulfilled orders). */
async function getUnitsByVariant(): Promise<Record<string, number>> {
  "use cache";
  cacheTag("orders-stats", "products");
  cacheLife("hours");
  try {
    const since = new Date(Date.now() - 180 * 86_400_000);
    const rows = await db.orderItem.groupBy({
      by: ["variantId"],
      where: { order: { status: { in: ["PAID", "FULFILLED"] }, createdAt: { gte: since } } },
      _sum: { quantity: true },
    });
    const out: Record<string, number> = {};
    for (const r of rows) out[r.variantId] = r._sum.quantity ?? 0;
    return out;
  } catch {
    return {};
  }
}

/** Active products of a collection, in collection order. SMART collections are evaluated from their rules. */
export async function getCollectionProductIds(slug: string): Promise<string[] | null> {
  "use cache";
  cacheTag("collections", "products", `collection:${slug}`);
  cacheLife("minutes");
  const c = await db.collection.findUnique({
    where: { slug },
    select: {
      type: true,
      rules: true,
      products: { where: { product: { status: "ACTIVE" } }, orderBy: { sortOrder: "asc" }, select: { productId: true } },
    },
  });
  if (!c) return null;
  if (c.type === "SMART") {
    try {
      const { getSmartCollectionProductIds } = await import("@/lib/collections/smart");
      return await getSmartCollectionProductIds(c.rules);
    } catch {
      return c.products.map((p) => p.productId);
    }
  }
  return c.products.map((p) => p.productId);
}

export type CatalogLoad = { products: CatalogProduct[] };

/**
 * Candidates priced for the shopper's market. `scopeIds` restricts (and orders) to a collection;
 * `position` then carries collection order for the "featured" sort.
 */
export async function loadCatalogProducts(sp: ShopPricing, scopeIds?: string[] | null): Promise<CatalogProduct[]> {
  const [raw, unitsByVariant, ratings] = await Promise.all([getCatalogCandidates(), getUnitsByVariant(), getRatingsForProducts()]);
  const order = scopeIds ? new Map(scopeIds.map((id, i) => [id, i])) : null;
  const out: CatalogProduct[] = [];
  for (const p of raw) {
    if (order && !order.has(p.id)) continue;
    const options = parseOptions(p.options, p.variants);
    let units = 0;
    const variants = p.variants.map((v) => {
      units += unitsByVariant[v.id] ?? 0;
      const price = priceVariant(sp, v);
      return {
        id: v.id,
        price: price.pricePaise,
        compare: price.comparePaise,
        stock: v.stock,
        backorder: v.allowBackorder,
        opts: [v.option1, v.option2, v.option3].slice(0, Math.max(options.length, 0)),
      };
    });
    const r = ratings[p.id];
    out.push({
      id: p.id,
      title: p.title,
      slug: p.slug,
      vendor: p.vendor,
      productType: p.productType,
      tags: p.tags,
      createdAt: p.createdAt,
      position: order ? (order.get(p.id) as number) : 0,
      description: p.description,
      image: p.images[0] ?? null,
      hoverImage: p.images[1] ? { url: p.images[1].url, alt: p.images[1].alt } : null,
      options,
      trackInventory: p.trackInventory,
      variants,
      units,
      rating: r && r.count > 0 ? r : null,
    });
  }
  return out;
}

/** Collections for predictive search (title match). */
export async function getSearchableCollections(): Promise<{ title: string; slug: string; image: string | null }[]> {
  "use cache";
  cacheTag("collections");
  cacheLife("minutes");
  try {
    const rows = await db.collection.findMany({ take: 300, orderBy: { title: "asc" }, select: { title: true, slug: true } });
    return rows.map((r) => ({ ...r, image: null }));
  } catch {
    return [];
  }
}

/** "Frequently bought together": other products co-occurring in paid orders with this one. */
export async function getFrequentlyBoughtIds(productId: string): Promise<string[]> {
  "use cache";
  cacheTag("orders-stats", `product-fbt:${productId}`);
  cacheLife("hours");
  try {
    const mine = await db.orderItem.findMany({
      where: { variant: { productId }, order: { status: { in: ["PAID", "FULFILLED"] } } },
      orderBy: { id: "desc" },
      take: 300,
      select: { orderId: true },
    });
    const orderIds = [...new Set(mine.map((m) => m.orderId))];
    if (!orderIds.length) return [];
    const others = await db.orderItem.findMany({
      where: { orderId: { in: orderIds }, variant: { productId: { not: productId }, product: { status: "ACTIVE" } } },
      select: { orderId: true, variant: { select: { productId: true } } },
    });
    const tally = new Map<string, Set<string>>();
    for (const o of others) {
      const set = tally.get(o.variant.productId) ?? new Set<string>();
      set.add(o.orderId);
      tally.set(o.variant.productId, set);
    }
    return [...tally.entries()]
      .filter(([, s]) => s.size >= 2)
      .sort((a, b) => b[1].size - a[1].size)
      .slice(0, 3)
      .map(([id]) => id);
  } catch {
    return [];
  }
}

/** Score related products: shared collection, type, vendor, tags. Pure on its inputs. */
export function relatedScore(base: { type: string | null; vendor: string | null; tags: string[] }, p: CatalogProduct, sameCollection: boolean): number {
  let s = sameCollection ? 6 : 0;
  if (base.type && p.productType === base.type) s += 4;
  if (base.vendor && p.vendor === base.vendor) s += 2;
  const set = new Set(base.tags.map((t) => t.toLowerCase()));
  for (const t of p.tags) if (set.has(t.toLowerCase())) s += 2;
  return s;
}

export async function getProductCollectionIds(productId: string): Promise<string[]> {
  "use cache";
  cacheTag("collections", `product-collections:${productId}`);
  cacheLife("minutes");
  try {
    const rows = await db.productCollection.findMany({ where: { productId }, select: { collectionId: true }, take: 20 });
    return rows.map((r) => r.collectionId);
  } catch {
    return [];
  }
}

export async function getRelatedIds(productId: string, base: { type: string | null; vendor: string | null; tags: string[] }, all: CatalogProduct[]): Promise<string[]> {
  const cols = await getProductCollectionIds(productId);
  let sameCol = new Set<string>();
  if (cols.length) {
    try {
      const rows = await db.productCollection.findMany({ where: { collectionId: { in: cols }, productId: { not: productId } }, select: { productId: true }, take: 300 });
      sameCol = new Set(rows.map((r) => r.productId));
    } catch {
      /* ignore */
    }
  }
  return all
    .filter((p) => p.id !== productId)
    .map((p) => ({ id: p.id, s: relatedScore(base, p, sameCol.has(p.id)) + (p.units > 0 ? 0.5 : 0) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .slice(0, 8)
    .map((x) => x.id);
}
