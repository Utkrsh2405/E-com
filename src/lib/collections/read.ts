import { db } from "@/lib/db";
import { sortItems, type SortItem } from "./order";
import { parseMeta } from "./rules";
import { getSmartCollectionProductIds } from "./smart";

/** Total units sold per product (PAID/FULFILLED orders). */
export async function getSoldByProduct(productIds: string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (!productIds.length) return out;
  const variants = await db.productVariant.findMany({ where: { productId: { in: productIds } }, select: { id: true, productId: true } });
  const owner = new Map(variants.map((v) => [v.id, v.productId]));
  const groups = await db.orderItem.groupBy({
    by: ["variantId"],
    where: { variantId: { in: [...owner.keys()] }, order: { status: { in: ["PAID", "FULFILLED"] } } },
    _sum: { quantity: true },
  });
  for (const g of groups) {
    const pid = owner.get(g.variantId);
    if (pid) out.set(pid, (out.get(pid) ?? 0) + (g._sum.quantity ?? 0));
  }
  return out;
}

export type CollectionLike = { id: string; type: "MANUAL" | "SMART"; rules: unknown };

/**
 * Ordered product ids for a collection, honouring meta.sort + meta.pinned, for BOTH manual and smart collections.
 * Storefront reads should call this (activeOnly defaults to true) instead of reading ProductCollection directly.
 * Returns [] for a draft (unpublished) collection unless `includeDraft` is set.
 */
export async function getCollectionProductIds(c: CollectionLike, opts: { activeOnly?: boolean; includeDraft?: boolean } = {}): Promise<string[]> {
  const meta = parseMeta(c.rules);
  if (meta.status === "draft" && !opts.includeDraft) return [];
  const activeOnly = opts.activeOnly !== false;

  // manual position
  let ids: string[];
  if (c.type === "SMART") {
    ids = await getSmartCollectionProductIds(c.rules, { activeOnly });
  } else {
    const rows = await db.productCollection.findMany({
      where: { collectionId: c.id, ...(activeOnly ? { product: { status: "ACTIVE" } } : {}) },
      orderBy: [{ sortOrder: "asc" }, { productId: "asc" }],
      select: { productId: true },
    });
    ids = rows.map((r) => r.productId);
  }
  if (!ids.length) return [];
  if (meta.sort === "manual" && !meta.pinned.length) return ids;

  const products = await db.product.findMany({
    where: { id: { in: ids } },
    select: { id: true, title: true, createdAt: true, variants: { select: { pricePaise: true } } },
  });
  const sold = meta.sort === "best-selling" ? await getSoldByProduct(ids) : new Map<string, number>();
  const pos = new Map(ids.map((id, i) => [id, i]));
  const items: SortItem[] = products.map((p) => ({
    id: p.id,
    title: p.title,
    createdAt: p.createdAt.getTime(),
    minPricePaise: p.variants.length ? Math.min(...p.variants.map((v) => v.pricePaise)) : Number.MAX_SAFE_INTEGER,
    sold: sold.get(p.id) ?? 0,
    position: pos.get(p.id) ?? 0,
  }));
  return sortItems(items, meta.sort, meta.pinned).map((i) => i.id);
}
