import { db } from "@/lib/db";
import type { Lookups, ProductDraft } from "./types";

export async function loadMarketCurrency(): Promise<Map<string, string>> {
  const markets = await db.market.findMany({ select: { handle: true, currency: true } });
  return new Map(markets.map((m) => [m.handle, m.currency]));
}

export async function loadCollections(): Promise<Map<string, string>> {
  const cols = await db.collection.findMany({ select: { id: true, slug: true, title: true } });
  const m = new Map<string, string>();
  for (const c of cols) {
    m.set(c.slug.toLowerCase(), c.id);
    if (!m.has(c.title.toLowerCase())) m.set(c.title.toLowerCase(), c.id);
  }
  return m;
}

/** Loads only what the given drafts reference (safe for large files: called per chunk). */
export async function loadLookups(drafts: ProductDraft[], shared?: { collections: Map<string, string>; marketCurrency: Map<string, string> }): Promise<Lookups> {
  const slugs = drafts.map((d) => d.handle);
  const skus = drafts.flatMap((d) => d.variants.map((v) => v.sku)).filter(Boolean);
  const pids = drafts.map((d) => d.pid).filter((x): x is string => !!x);

  const [bySlug, bySku, byPid, collections, marketCurrency] = await Promise.all([
    slugs.length ? db.product.findMany({ where: { slug: { in: slugs } }, select: { id: true, slug: true, pid: true } }) : [],
    skus.length ? db.productVariant.findMany({ where: { sku: { in: skus, mode: "insensitive" } }, select: { sku: true, product: { select: { id: true, slug: true } } } }) : [],
    pids.length ? db.product.findMany({ where: { pid: { in: pids } }, select: { id: true, slug: true, pid: true } }) : [],
    shared?.collections ?? loadCollections(),
    shared?.marketCurrency ?? loadMarketCurrency(),
  ]);

  return {
    productsBySlug: new Map(bySlug.map((p) => [p.slug, { id: p.id, pid: p.pid }])),
    skuOwner: new Map(bySku.map((v) => [v.sku.toLowerCase(), { productId: v.product.id, slug: v.product.slug }])),
    pidOwner: new Map(byPid.map((p) => [p.pid!, p.slug])),
    productsByPid: new Map(byPid.map((p) => [p.pid!, { id: p.id, slug: p.slug }])),
    collections,
    marketCurrency,
  };
}
