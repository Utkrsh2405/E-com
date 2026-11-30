import { revalidatePath, revalidateTag } from "next/cache";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { parsePublishedAt, slugify, type ProductInput } from "./schema";
import type { NormalizedProduct } from "./save-normalize";

export function bustProductCaches(slugs: (string | undefined | null)[], collections = false) {
  revalidateTag("products", "max");
  if (collections) revalidateTag("collections", "max");
  for (const s of new Set(slugs)) if (s) revalidateTag(`product:${s}`, "max");
  revalidatePath("/admin/products");
}

export async function uniqueSlug(base: string, excludeId?: string): Promise<string> {
  const candidates = [base, ...Array.from({ length: 30 }, (_, i) => `${base}-${i + 2}`)];
  const hits = await db.product.findMany({ where: { slug: { in: candidates } }, select: { id: true, slug: true } });
  const taken = new Map(hits.map((h) => [h.slug, h.id]));
  for (const c of candidates) {
    const owner = taken.get(c);
    if (!owner || owner === excludeId) return c;
  }
  return `${base}-${Date.now().toString(36)}`;
}

export class SaveError extends Error {}

type Existing = { id: string; slug: string; seoMetaId: string | null; publishedAt: Date | null; variants: { id: string }[] };

/** Runs the whole product write in ONE transaction. Throws SaveError for user-facing failures. */
export async function persistProduct(args: {
  d: ProductInput;
  n: NormalizedProduct;
  slug: string;
  existing: Existing | null;
  userId: string;
  activeMarketIds: string[];
  currentAlt: Map<string, string | null>;
}): Promise<string> {
  const { d, n, slug, existing, userId, activeMarketIds, currentAlt } = args;
  const templateId = d.templateId === "default" ? null : d.templateId;
  const publishedAt =
    parsePublishedAt(d.publishedAt) ?? (d.status === "ACTIVE" ? (existing?.publishedAt ?? new Date()) : null);
  const seoData = { title: d.seoTitle || null, description: d.seoDescription || null };
  const hasSeo = !!(d.seoTitle || d.seoDescription);

  const productData = {
    title: d.title,
    slug,
    description: d.description || null,
    status: d.status,
    templateId,
    vendor: d.vendor || null,
    productType: d.productType || null,
    tags: n.tags,
    options: n.options.length ? n.options : Prisma.DbNull,
    metafields: n.metafields.length ? n.metafields : Prisma.DbNull,
    hsnCode: d.hsnCode || null,
    weightGrams: n.weightGrams,
    requiresShipping: d.requiresShipping,
    trackInventory: d.trackInventory,
    publishedAt,
    pid: d.pid || null,
  };

  return db.$transaction(
    async (tx) => {
      let productId: string;
      if (!existing) {
        const p = await tx.product.create({
          data: { ...productData, ...(hasSeo ? { seoMeta: { create: seoData } } : {}) },
          select: { id: true },
        });
        productId = p.id;
      } else {
        productId = existing.id;
        const keep = new Set(n.variants.map((v) => v.id).filter((x): x is string => !!x));
        const own = new Set(existing.variants.map((v) => v.id));
        if ([...keep].some((k) => !own.has(k))) throw new SaveError("Invalid variant id");
        const removed = [...own].filter((vid) => !keep.has(vid));
        if (removed.length) {
          const used = await tx.orderItem.count({ where: { variantId: { in: removed } } });
          if (used) throw new SaveError("Cannot remove variants that have orders; set stock to 0 instead");
          await tx.productVariant.deleteMany({ where: { id: { in: removed } } });
        }
        let seoRel: object = {};
        if (existing.seoMetaId) await tx.seoMeta.update({ where: { id: existing.seoMetaId }, data: seoData });
        else if (hasSeo) seoRel = { seoMeta: { create: seoData } };
        await tx.product.update({ where: { id: existing.id }, data: { ...productData, ...seoRel } });
      }

      // ---- variants (stock edits are applied as deltas so concurrent sales/restocks survive)
      const idByKey = new Map<string, string>();
      const toCreate = n.variants.filter((v) => !v.id);
      for (const v of n.variants) {
        if (!v.id) continue;
        idByKey.set(v.key, v.id);
        await tx.productVariant.update({
          where: { id: v.id },
          data: {
            sku: v.sku, title: v.title, pricePaise: v.pricePaise, comparePaise: v.comparePaise, costPaise: v.costPaise,
            barcode: v.barcode, weightGrams: v.weightGrams, option1: v.option1, option2: v.option2, option3: v.option3,
            allowBackorder: v.allowBackorder, position: v.position, imageMediaId: v.imageMediaId,
            ...(v.attributes ? { attributes: v.attributes } : {}),
          },
        });
        const delta = v.stockOrig === undefined ? 0 : v.stock - v.stockOrig;
        if (delta !== 0) {
          const res = await tx.productVariant.updateMany({
            where: { id: v.id, ...(delta < 0 ? { stock: { gte: -delta } } : {}) },
            data: { stock: { increment: delta } },
          });
          if (res.count !== 1) throw new SaveError("Stock changed (units were sold); reload and retry");
          const after = await tx.productVariant.findUnique({ where: { id: v.id }, select: { stock: true } });
          await tx.inventoryLog.create({ data: { variantId: v.id, delta, reason: "manual", userId, stockAfter: after?.stock ?? null } });
        }
      }
      if (toCreate.length) {
        const created = await tx.productVariant.createManyAndReturn({
          data: toCreate.map((v) => ({
            productId, sku: v.sku, title: v.title, pricePaise: v.pricePaise, comparePaise: v.comparePaise, costPaise: v.costPaise,
            stock: v.stock, barcode: v.barcode, weightGrams: v.weightGrams, option1: v.option1, option2: v.option2,
            option3: v.option3, allowBackorder: v.allowBackorder, position: v.position, imageMediaId: v.imageMediaId,
            attributes: v.attributes ?? undefined,
          })),
          select: { id: true, sku: true, stock: true },
        });
        const bySku = new Map(created.map((c) => [c.sku, c]));
        for (const v of toCreate) {
          const c = bySku.get(v.sku);
          if (!c) throw new SaveError("Variant creation failed");
          idByKey.set(v.key, c.id);
        }
        const logs = created.filter((c) => c.stock > 0).map((c) => ({ variantId: c.id, delta: c.stock, reason: "manual", userId, stockAfter: c.stock, note: "Initial stock" }));
        if (logs.length) await tx.inventoryLog.createMany({ data: logs });
      }

      // ---- market prices (only active markets are managed here)
      if (activeMarketIds.length) {
        const variantIds = [...idByKey.values()];
        await tx.variantMarketPrice.deleteMany({ where: { variantId: { in: variantIds }, marketId: { in: activeMarketIds } } });
        const rows = n.variants.flatMap((v) =>
          v.market.map((m) => ({ variantId: idByKey.get(v.key)!, marketId: m.marketId, pricePaise: m.pricePaise, comparePaise: m.comparePaise })),
        );
        if (rows.length) await tx.variantMarketPrice.createMany({ data: rows });
      }

      // ---- media gallery (+ per-image alt text)
      await tx.productMedia.deleteMany({ where: { productId } });
      if (d.media.length) {
        await tx.productMedia.createMany({ data: d.media.map((m, i) => ({ productId, mediaId: m.mediaId, position: i })) });
        for (const m of d.media) {
          if (currentAlt.has(m.mediaId) && (currentAlt.get(m.mediaId) ?? "") !== m.alt)
            await tx.mediaAsset.update({ where: { id: m.mediaId }, data: { altText: m.alt || null } });
        }
      }

      // ---- collections
      const want = new Set(d.collectionIds);
      await tx.productCollection.deleteMany({ where: { productId, collectionId: { notIn: [...want] } } });
      if (want.size) {
        await tx.productCollection.createMany({
          data: [...want].map((collectionId) => ({ productId, collectionId })),
          skipDuplicates: true,
        });
      }
      return productId;
    },
    { timeout: 30_000, maxWait: 10_000 },
  );
}

export { slugify };
