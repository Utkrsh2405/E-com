import { db } from "@/lib/db";
import { Prisma } from "@/generated/prisma/client";
import { buildWhere, type ListParams, type ProductFilters } from "./list-params";

const MAX_SORT_IDS = 5000;

export async function getProduct(id: string) {
  return db.product.findUnique({
    where: { id },
    include: {
      variants: { orderBy: [{ position: "asc" }, { id: "asc" }], include: { marketPrices: true } },
      media: { orderBy: { position: "asc" }, include: { media: { select: { id: true, url: true, altText: true, width: true, height: true, sizeBytes: true } } } },
      collections: { select: { collectionId: true } },
      seoMeta: { select: { title: true, description: true } },
    },
  });
}

/** Sorted ids for aggregate sorts (price / stock). Identifiers come from a hard-coded whitelist. */
async function idsSortedByAggregate(where: Prisma.ProductWhereInput, sort: "price" | "stock", dir: "asc" | "desc") {
  const rows = await db.product.findMany({ where, select: { id: true }, take: MAX_SORT_IDS });
  const ids = rows.map((r) => r.id);
  if (!ids.length) return ids;
  const col = sort === "price" ? Prisma.sql`MIN(v."pricePaise")` : Prisma.sql`COALESCE(SUM(v."stock"), 0)`;
  const direction = dir === "asc" ? Prisma.sql`ASC` : Prisma.sql`DESC`;
  const sorted = await db.$queryRaw<{ id: string }[]>(Prisma.sql`
    SELECT p."id" AS id FROM "Product" p
    LEFT JOIN "ProductVariant" v ON v."productId" = p."id"
    WHERE p."id" = ANY(${ids})
    GROUP BY p."id"
    ORDER BY ${col} ${direction} NULLS LAST, p."id" ASC`);
  return sorted.map((r) => r.id);
}

const rowSelect = {
  id: true, title: true, slug: true, status: true, vendor: true, productType: true, tags: true, updatedAt: true,
  variants: { select: { id: true, sku: true, pricePaise: true, stock: true }, orderBy: { position: "asc" as const } },
  media: { orderBy: { position: "asc" as const }, take: 1, select: { media: { select: { url: true, altText: true } } } },
  _count: { select: { media: true } },
} satisfies Prisma.ProductSelect;

export async function listProducts(p: ListParams) {
  const where = buildWhere(p);
  const skip = (p.page - 1) * p.size;
  // Started now and awaited with the rows, so the two queries overlap.
  const totalQuery = db.product.count({ where }).then((n) => n);
  totalQuery.catch(() => {}); // surfaced by the await below

  let rows;
  if (p.sort === "price" || p.sort === "stock") {
    const ids = await idsSortedByAggregate(where, p.sort, p.dir);
    const pageIds = ids.slice(skip, skip + p.size);
    const found = await db.product.findMany({ where: { id: { in: pageIds } }, select: rowSelect });
    const byId = new Map(found.map((r) => [r.id, r]));
    rows = pageIds.map((id) => byId.get(id)).filter((r): r is (typeof found)[number] => !!r);
  } else {
    const orderBy: Prisma.ProductOrderByWithRelationInput[] = [
      p.sort === "created" ? { createdAt: p.dir }
        : p.sort === "title" ? { title: p.dir }
        : p.sort === "status" ? { status: p.dir }
        : p.sort === "vendor" ? { vendor: { sort: p.dir, nulls: "last" } }
        : { updatedAt: p.dir },
      { id: "asc" },
    ];
    rows = await db.product.findMany({ where, orderBy, skip, take: p.size, select: rowSelect });
  }
  return { rows, total: await totalQuery };
}

export type ProductListRow = Awaited<ReturnType<typeof listProducts>>["rows"][number];

export async function getListFacets() {
  const [vendors, types, tags, collections] = await Promise.all([
    db.product.findMany({ where: { vendor: { not: null } }, distinct: ["vendor"], select: { vendor: true }, orderBy: { vendor: "asc" }, take: 300 }),
    db.product.findMany({ where: { productType: { not: null } }, distinct: ["productType"], select: { productType: true }, orderBy: { productType: "asc" }, take: 300 }),
    db.$queryRaw<{ tag: string }[]>(Prisma.sql`SELECT DISTINCT unnest("tags") AS tag FROM "Product" ORDER BY 1 LIMIT 300`),
    db.collection.findMany({ select: { id: true, title: true }, orderBy: { title: "asc" }, take: 500 }),
  ]);
  return {
    vendors: vendors.map((v) => v.vendor!).filter(Boolean),
    types: types.map((t) => t.productType!).filter(Boolean),
    tags: tags.map((t) => t.tag),
    collections,
  };
}

/** Editor facets: autocomplete sources + active markets. */
export async function getEditorFacets() {
  const [facets, markets] = await Promise.all([
    getListFacets(),
    db.market.findMany({ where: { isActive: true }, orderBy: [{ isPrimary: "desc" }, { name: "asc" }], take: 50 }),
  ]);
  return { ...facets, markets };
}

/** Ids for a bulk selection: explicit ids or everything matching filters, capped. */
export async function resolveSelection(sel: { ids?: string[]; filter?: ProductFilters }, cap = 500): Promise<{ ids: string[]; truncated: boolean }> {
  if (sel.ids) {
    const ids = [...new Set(sel.ids)].slice(0, cap + 1);
    return { ids: ids.slice(0, cap), truncated: ids.length > cap };
  }
  const rows = await db.product.findMany({ where: buildWhere(sel.filter!), select: { id: true }, orderBy: { id: "asc" }, take: cap + 1 });
  return { ids: rows.slice(0, cap).map((r) => r.id), truncated: rows.length > cap };
}
