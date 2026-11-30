"use server";

import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/guard";
import { limitBy } from "@/lib/rate-limit";
import { parsePasteLines, planBulkAdd, sortItems, type BulkAddReport, type SortItem } from "./order";
import { getSoldByProduct } from "./read";
import { SORTS } from "./rules";
import { previewSmartRules } from "./smart";

export type PickerProduct = { id: string; title: string; vendor: string | null; productType: string | null; status: string; image: string | null };

const filterSchema = z.object({
  q: z.string().trim().max(100).default(""),
  vendor: z.string().trim().max(100).default(""),
  type: z.string().trim().max(100).default(""),
  tag: z.string().trim().max(60).default(""),
  status: z.enum(["", "DRAFT", "ACTIVE", "ARCHIVED"]).default(""),
});
export type PickerFilters = z.input<typeof filterSchema>;

const PAGE = 30;
const ALL_CAP = 1000;

function whereFrom(f: z.infer<typeof filterSchema>): Prisma.ProductWhereInput {
  const and: Prisma.ProductWhereInput[] = [];
  if (f.q) {
    const c = { contains: f.q, mode: "insensitive" as const };
    and.push({ OR: [{ title: c }, { slug: c }, { pid: c }, { variants: { some: { sku: c } } }] });
  }
  if (f.vendor) and.push({ vendor: f.vendor });
  if (f.type) and.push({ productType: f.type });
  if (f.tag) and.push({ tags: { has: f.tag } });
  if (f.status) and.push({ status: f.status });
  return and.length ? { AND: and } : {};
}

const sel = {
  id: true,
  title: true,
  vendor: true,
  productType: true,
  status: true,
  media: { orderBy: { position: "asc" as const }, take: 1, select: { media: { select: { url: true } } } },
} satisfies Prisma.ProductSelect;

/** Paged product search for the "Add products" modal. */
export async function searchProductsForPicker(input: PickerFilters, page = 1): Promise<{ items: PickerProduct[]; total: number; hasMore: boolean } | { error: string }> {
  const user = await requirePermission("collections:write");
  await requirePermission("products:read");
  if (!(await limitBy("collection-picker", user.id, 120, 60))) return { error: "Too many searches; slow down" };
  const f = filterSchema.safeParse(input);
  if (!f.success) return { error: "Invalid filters" };
  const pg = Math.min(Math.max(Math.floor(page) || 1, 1), 1000);
  const where = whereFrom(f.data);
  const [total, rows] = await Promise.all([
    db.product.count({ where }),
    db.product.findMany({ where, orderBy: [{ title: "asc" }, { id: "asc" }], skip: (pg - 1) * PAGE, take: PAGE, select: sel }),
  ]);
  return {
    total,
    hasMore: pg * PAGE < total,
    items: rows.map((r) => ({ id: r.id, title: r.title, vendor: r.vendor, productType: r.productType, status: r.status, image: r.media[0]?.media.url ?? null })),
  };
}

/** "Select all N matching": returns up to 1000 ids + titles for the current filters. */
export async function resolveAllMatching(input: PickerFilters): Promise<{ items: { id: string; title: string }[]; truncated: boolean } | { error: string }> {
  const user = await requirePermission("collections:write");
  await requirePermission("products:read");
  if (!(await limitBy("collection-picker-all", user.id, 20, 60))) return { error: "Too many requests; slow down" };
  const f = filterSchema.safeParse(input);
  if (!f.success) return { error: "Invalid filters" };
  const rows = await db.product.findMany({ where: whereFrom(f.data), orderBy: [{ title: "asc" }, { id: "asc" }], take: ALL_CAP + 1, select: { id: true, title: true } });
  return { items: rows.slice(0, ALL_CAP), truncated: rows.length > ALL_CAP };
}

export async function getPickerFacets(): Promise<{ vendors: string[]; types: string[]; tags: string[] }> {
  await requirePermission("collections:write");
  const [v, t, tags] = await Promise.all([
    db.product.findMany({ where: { vendor: { not: null } }, distinct: ["vendor"], select: { vendor: true }, orderBy: { vendor: "asc" }, take: 300 }),
    db.product.findMany({ where: { productType: { not: null } }, distinct: ["productType"], select: { productType: true }, orderBy: { productType: "asc" }, take: 300 }),
    db.$queryRaw<{ t: string }[]>`SELECT DISTINCT unnest("tags") AS t FROM "Product" ORDER BY t LIMIT 300`,
  ]);
  return {
    vendors: v.map((x) => x.vendor!).filter(Boolean),
    types: t.map((x) => x.productType!).filter(Boolean),
    tags: tags.map((x) => x.t),
  };
}

export type PasteResult = { report: BulkAddReport; added: { id: string; title: string }[]; truncated: boolean } | { error: string };

/** Resolve pasted SKUs / handles (slugs) / PIDs against the catalog. Pure lookup: the client merges `added` into its list. */
export async function resolveBulkPaste(text: string, existingIds: string[]): Promise<PasteResult> {
  const user = await requirePermission("collections:write");
  await requirePermission("products:read");
  if (!(await limitBy("collection-paste", user.id, 30, 60))) return { error: "Too many requests; slow down" };
  if (typeof text !== "string" || text.length > 100_000) return { error: "Input too large" };
  const { tokens, duplicates, truncated } = parsePasteLines(text);
  if (!tokens.length) return { error: "Nothing to add: paste one SKU or handle per line" };
  const lower = tokens.map((t) => t.toLowerCase());

  const [variants, products] = await Promise.all([
    db.productVariant.findMany({ where: { sku: { in: tokens, mode: "insensitive" } }, select: { sku: true, productId: true }, take: 5000 }),
    db.product.findMany({
      where: { OR: [{ slug: { in: lower } }, { pid: { in: tokens, mode: "insensitive" } }] },
      select: { id: true, slug: true, pid: true },
      take: 5000,
    }),
  ]);
  const resolve = new Map<string, string>();
  for (const p of products) {
    resolve.set(p.slug.toLowerCase(), p.id);
    if (p.pid) resolve.set(p.pid.toLowerCase(), p.id);
  }
  for (const v of variants) resolve.set(v.sku.toLowerCase(), v.productId); // SKUs win on ambiguity
  const report = planBulkAdd(tokens, resolve, new Set(existingIds));
  report.duplicates.push(...duplicates);
  const titles = report.toAdd.length
    ? await db.product.findMany({ where: { id: { in: report.toAdd } }, select: { id: true, title: true } })
    : [];
  const byId = new Map(titles.map((t) => [t.id, t.title]));
  return { report, added: report.toAdd.map((id) => ({ id, title: byId.get(id) ?? id })), truncated };
}

/** Live preview for the smart-collection rule builder: count + first 20 matches. */
export async function previewSmartCollection(ruleSetJson: string, activeOnly = true): Promise<{ count: number; sample: { id: string; title: string; status: string; vendor: string | null }[] } | { error: string }> {
  const user = await requirePermission("collections:write");
  await requirePermission("products:read");
  if (!(await limitBy("collection-preview", user.id, 120, 60))) return { error: "Too many previews; slow down" };
  if (typeof ruleSetJson !== "string" || ruleSetJson.length > 100_000) return { error: "Rules too large" };
  let parsed: unknown;
  try {
    parsed = JSON.parse(ruleSetJson);
  } catch {
    return { error: "Invalid rules" };
  }
  return previewSmartRules(parsed, activeOnly);
}

const sortInput = z.object({ ids: z.array(z.string().max(64)).max(5000), sort: z.enum(SORTS), pinned: z.array(z.string().max(64)).max(100).default([]) });

/** Compute the order a given auto-sort would produce for a manual list ("Apply sort to manual order"). */
export async function computeSortedOrder(input: z.input<typeof sortInput>): Promise<{ ids: string[] } | { error: string }> {
  await requirePermission("collections:write");
  const p = sortInput.safeParse(input);
  if (!p.success) return { error: "Invalid request" };
  const { ids, sort, pinned } = p.data;
  if (sort === "manual") return { ids };
  const [rows, sold] = await Promise.all([
    db.product.findMany({ where: { id: { in: ids } }, select: { id: true, title: true, createdAt: true, variants: { select: { pricePaise: true } } } }),
    sort === "best-selling" ? getSoldByProduct(ids) : Promise.resolve(new Map<string, number>()),
  ]);
  const pos = new Map(ids.map((id, i) => [id, i]));
  const items: SortItem[] = rows.map((r) => ({
    id: r.id,
    title: r.title,
    createdAt: r.createdAt.getTime(),
    minPricePaise: r.variants.length ? Math.min(...r.variants.map((v) => v.pricePaise)) : Number.MAX_SAFE_INTEGER,
    sold: sold.get(r.id) ?? 0,
    position: pos.get(r.id) ?? 0,
  }));
  const sorted = sortItems(items, sort, pinned).map((i) => i.id);
  const known = new Set(sorted);
  return { ids: [...sorted, ...ids.filter((id) => !known.has(id))] };
}
