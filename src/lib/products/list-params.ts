import type { Prisma } from "@/generated/prisma/client";
import { z } from "zod";

export const LOW_STOCK_THRESHOLD = 5;
export const PAGE_SIZES = [25, 50, 100] as const;
export const SORTS = ["updated", "created", "title", "status", "vendor", "price", "stock"] as const;
export type ProductSort = (typeof SORTS)[number];

export const filtersSchema = z.object({
  q: z.string().trim().max(100).default(""),
  status: z.enum(["", "DRAFT", "ACTIVE", "ARCHIVED"]).default(""),
  vendor: z.string().trim().max(100).default(""),
  type: z.string().trim().max(100).default(""),
  tag: z.string().trim().max(60).default(""),
  collection: z.string().trim().max(64).default(""),
  stock: z.enum(["", "low", "out", "in"]).default(""),
  images: z.enum(["", "yes", "no"]).default(""),
});
export type ProductFilters = z.infer<typeof filtersSchema>;

export const EMPTY_FILTERS: ProductFilters = { q: "", status: "", vendor: "", type: "", tag: "", collection: "", stock: "", images: "" };

export type ListParams = ProductFilters & { sort: ProductSort; dir: "asc" | "desc"; page: number; size: (typeof PAGE_SIZES)[number] };

type Raw = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

/** Never throws: invalid values fall back to defaults. */
export function parseListParams(sp: Raw): ListParams {
  const f = filtersSchema.safeParse({
    q: one(sp.q), status: one(sp.status), vendor: one(sp.vendor), type: one(sp.type), tag: one(sp.tag),
    collection: one(sp.collection), stock: one(sp.stock), images: one(sp.images),
  });
  const filters = f.success ? f.data : EMPTY_FILTERS;
  const sortRaw = one(sp.sort);
  const sort = (SORTS as readonly string[]).includes(sortRaw) ? (sortRaw as ProductSort) : "updated";
  const dir = one(sp.dir) === "asc" ? "asc" : one(sp.dir) === "desc" ? "desc" : sort === "title" || sort === "vendor" ? "asc" : "desc";
  const page = Math.min(Math.max(parseInt(one(sp.page), 10) || 1, 1), 10_000);
  const sizeN = parseInt(one(sp.size), 10);
  const size = (PAGE_SIZES as readonly number[]).includes(sizeN) ? (sizeN as ListParams["size"]) : 25;
  return { ...filters, sort, dir, page, size };
}

export function buildWhere(f: ProductFilters): Prisma.ProductWhereInput {
  const and: Prisma.ProductWhereInput[] = [];
  if (f.q) {
    const c = { contains: f.q, mode: "insensitive" as const };
    and.push({
      OR: [
        { title: c }, { slug: c }, { vendor: c }, { productType: c }, { pid: c },
        { tags: { has: f.q } },
        { variants: { some: { OR: [{ sku: c }, { barcode: c }] } } },
      ],
    });
  }
  if (f.status) and.push({ status: f.status });
  if (f.vendor) and.push({ vendor: f.vendor });
  if (f.type) and.push({ productType: f.type });
  if (f.tag) and.push({ tags: { has: f.tag } });
  if (f.collection) and.push({ collections: { some: { collectionId: f.collection } } });
  if (f.stock === "out") and.push({ variants: { none: { stock: { gt: 0 } } } });
  if (f.stock === "in") and.push({ variants: { some: { stock: { gt: 0 } } } });
  if (f.stock === "low") and.push({ variants: { some: { stock: { gt: 0, lte: LOW_STOCK_THRESHOLD } } } });
  if (f.images === "yes") and.push({ media: { some: {} } });
  if (f.images === "no") and.push({ media: { none: {} } });
  return and.length ? { AND: and } : {};
}

/** Query string for links, omitting defaults. */
export function toQuery(p: Partial<ListParams>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(p)) {
    if (v === undefined || v === "" || v === null) continue;
    sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : "";
}

export type StockLevel = "out" | "low" | "ok";
export function stockLevel(total: number): StockLevel {
  return total <= 0 ? "out" : total <= LOW_STOCK_THRESHOLD ? "low" : "ok";
}
