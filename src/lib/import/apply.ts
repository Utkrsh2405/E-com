import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { allocatePid, generateUniqueSku, type IdRules } from "@/lib/skugen";
import { importImageFromUrl, mapPool } from "./fetch-image";
import type { CheckedProduct, ImportOptions, ProductDraft } from "./types";
import { slugifyHandle } from "./values";

export type ProductResult = {
  handle: string;
  outcome: "created" | "updated" | "skipped" | "failed";
  images: number;
  imagesFailed: number;
  message?: string;
  warnings: string[];
};

export type ApplyContext = {
  userId: string;
  rules: IdRules;
  options: ImportOptions;
  marketIds: Map<string, string>; // market handle -> id
  /** SKUs reserved by earlier products in this chunk (lower-case), shared across calls in a chunk. */
  reservedSkus: Set<string>;
};

const clean = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;

function buildOptions(d: ProductDraft): { name: string; values: string[] }[] | null {
  const out: { name: string; values: string[] }[] = [];
  for (let i = 0; i < 3; i++) {
    const name = d.optionNames[i];
    if (!name) continue;
    const values: string[] = [];
    for (const v of d.variants) {
      const val = v.options[i];
      if (val && !values.some((x) => x.toLowerCase() === val.toLowerCase())) values.push(val);
    }
    out.push({ name, values });
  }
  return out.length ? out : null;
}

/** Product-level tag/collection housekeeping and every write for one product happen in one transaction. */
export async function applyProduct(c: CheckedProduct, ctx: ApplyContext): Promise<ProductResult> {
  const d = c.draft;
  const result: ProductResult = { handle: d.handle, outcome: "skipped", images: 0, imagesFailed: 0, warnings: [] };
  if (c.blocked || c.action === "skip") return result;

  // 1) images (network, outside the transaction); failures are warnings
  const imageIds = new Map<string, string>(); // src -> media id
  if (ctx.options.downloadImages && d.images.length) {
    const res = await mapPool(d.images, 3, (im) => importImageFromUrl(im.src, im.alt ?? d.title ?? null));
    res.forEach((r, i) => {
      if (r.ok) {
        imageIds.set(d.images[i].src, r.value.id);
        result.images++;
      } else {
        result.imagesFailed++;
        result.warnings.push(`Line ${d.images[i].line}: image could not be imported (${r.error})`);
      }
    });
  }

  // 2) ids (atomic counters; outside the transaction on purpose so a rollback never reuses a number)
  const existing = c.existingId
    ? await db.product.findUnique({
        where: { id: c.existingId },
        select: { id: true, pid: true, slug: true, seoMetaId: true, variants: { select: { id: true, sku: true, stock: true, option1: true, option2: true, option3: true } } },
      })
    : null;
  if (c.existingId && !existing) {
    result.outcome = "failed";
    result.message = "Product disappeared during import";
    return result;
  }
  let pid: string | null = d.pid ?? existing?.pid ?? null;
  if (!pid && ctx.options.autoIds) pid = await allocatePid(ctx.rules);

  const skuFor = new Map<number, string>();
  for (const [i, v] of d.variants.entries()) {
    if (v.sku) {
      skuFor.set(i, v.sku);
      ctx.reservedSkus.add(v.sku.toLowerCase());
      continue;
    }
    // Blank SKU on update: reuse the SKU of the existing variant with the same option combo
    const match = existing?.variants.find((ev) => [ev.option1, ev.option2, ev.option3].every((o, k) => (o ?? "").toLowerCase() === (v.options[k] ?? "").toLowerCase()));
    if (match && d.optionNames.some(Boolean)) {
      skuFor.set(i, match.sku);
      continue;
    }
    if (!ctx.options.autoIds) {
      result.outcome = "failed";
      result.message = "Missing SKU";
      return result;
    }
    skuFor.set(i, await generateUniqueSku({ title: d.title || existing?.slug || d.handle, vendor: d.vendor, options: v.options.filter((o): o is string => !!o) }, { rules: ctx.rules, reserved: ctx.reservedSkus }));
  }

  // 3) transaction
  try {
    const outcome = await db.$transaction(
      async (tx) => {
        const options = buildOptions(d);
        let productId: string;
        const status = d.status ?? undefined;

        let seoMetaId = existing?.seoMetaId ?? null;
        if (d.seoTitle || d.seoDesc) {
          if (seoMetaId) await tx.seoMeta.update({ where: { id: seoMetaId }, data: clean({ title: d.seoTitle ?? undefined, description: d.seoDesc ?? undefined }) });
          else seoMetaId = (await tx.seoMeta.create({ data: { title: d.seoTitle, description: d.seoDesc } })).id;
        }

        if (!existing) {
          const created = await tx.product.create({
            data: {
              title: d.title,
              slug: d.handle,
              description: d.body,
              status: status ?? "DRAFT",
              pid,
              vendor: d.vendor,
              productType: d.type,
              tags: d.tags ?? [],
              options: options ?? undefined,
              hsnCode: d.hsn,
              publishedAt: (status ?? "DRAFT") === "ACTIVE" ? new Date() : null,
              seoMetaId,
            },
          });
          productId = created.id;
        } else {
          productId = existing.id;
          await tx.product.update({
            where: { id: existing.id },
            data: clean({
              title: d.title || undefined,
              description: d.body ?? undefined,
              status,
              publishedAt: status === "ACTIVE" ? new Date() : undefined,
              pid: existing.pid ? undefined : (pid ?? undefined),
              vendor: d.vendor ?? undefined,
              productType: d.type ?? undefined,
              tags: d.tags ?? undefined,
              options: options ?? undefined,
              hsnCode: d.hsn ?? undefined,
              seoMetaId: seoMetaId ?? undefined,
            }) as Prisma.ProductUncheckedUpdateInput,
          });
        }

        // media links
        for (const [i, im] of d.images.entries()) {
          const mediaId = imageIds.get(im.src);
          if (!mediaId) continue;
          await tx.productMedia.upsert({
            where: { productId_mediaId: { productId, mediaId } },
            update: { position: im.position },
            create: { productId, mediaId, position: im.position ?? i + 1 },
          });
        }

        // variants
        const byVariantSku = new Map((existing?.variants ?? []).map((v) => [v.sku.toLowerCase(), v]));
        let position = existing ? existing.variants.length : 0;
        for (const [i, v] of d.variants.entries()) {
          const sku = skuFor.get(i)!;
          const hit = byVariantSku.get(sku.toLowerCase());
          let compare = v.comparePaise;
          if (compare != null && v.pricePaise != null && compare <= v.pricePaise) compare = null;
          const attributes: Record<string, string> = {};
          d.optionNames.forEach((n, k) => {
            if (n && v.options[k]) attributes[n.toLowerCase()] = v.options[k]!;
          });
          const title = v.options.filter(Boolean).join(" / ") || null;
          const imageMediaId = v.imageSrc ? imageIds.get(v.imageSrc) : undefined;
          const common = {
            barcode: v.barcode ?? undefined,
            weightGrams: v.weightGrams ?? undefined,
            costPaise: v.costPaise ?? undefined,
            imageMediaId,
            option1: v.options[0] ?? undefined,
            option2: v.options[1] ?? undefined,
            option3: v.options[2] ?? undefined,
          };
          let variantId: string;
          if (hit) {
            variantId = hit.id;
            await tx.productVariant.update({
              where: { id: hit.id },
              data: clean({
                ...common,
                title: title ?? undefined,
                attributes: Object.keys(attributes).length ? attributes : undefined,
                pricePaise: v.pricePaise ?? undefined,
                comparePaise: v.pricePaise != null ? compare : undefined,
              }),
            });
            if (v.stock != null) await setStock(tx, hit.id, hit.stock, v.stock, ctx.userId);
          } else {
            const created = await tx.productVariant.create({
              data: {
                ...common,
                productId,
                sku,
                title,
                attributes: Object.keys(attributes).length ? attributes : undefined,
                pricePaise: v.pricePaise ?? 0,
                comparePaise: compare,
                stock: v.stock ?? 0,
                position: position++,
              },
            });
            variantId = created.id;
            if ((v.stock ?? 0) > 0) {
              await tx.inventoryLog.create({ data: { variantId, delta: v.stock!, reason: "import", note: "Initial stock from import", userId: ctx.userId, stockAfter: v.stock! } });
            }
          }
          // market prices
          for (const [handle, mp] of Object.entries(v.marketPrices)) {
            const marketId = ctx.marketIds.get(handle);
            if (!marketId) continue;
            const current = await tx.variantMarketPrice.findUnique({ where: { variantId_marketId: { variantId, marketId } } });
            const price = mp.pricePaise ?? current?.pricePaise;
            if (price == null) {
              result.warnings.push(`Line ${v.line}: compare-at for market "${handle}" ignored because no price was given`);
              continue;
            }
            const cmp = mp.comparePaise !== undefined ? mp.comparePaise : (current?.comparePaise ?? null);
            const finalCompare = cmp != null && cmp <= price ? null : cmp;
            await tx.variantMarketPrice.upsert({
              where: { variantId_marketId: { variantId, marketId } },
              update: { pricePaise: price, comparePaise: finalCompare },
              create: { variantId, marketId, pricePaise: price, comparePaise: finalCompare },
            });
          }
        }

        // collections
        const ids = new Set(c.collectionIds);
        if (ctx.options.createCollections) {
          for (const key of c.missingCollections) {
            const slug = slugifyHandle(key);
            if (!slug) continue;
            const col = await tx.collection.upsert({ where: { slug }, update: {}, create: { title: key.slice(0, 120), slug } });
            ids.add(col.id);
          }
        }
        if (ids.size) {
          await tx.productCollection.createMany({ data: [...ids].map((collectionId) => ({ productId, collectionId })), skipDuplicates: true });
        }
        return existing ? ("updated" as const) : ("created" as const);
      },
      { timeout: 30_000, maxWait: 10_000 },
    );
    result.outcome = outcome;
  } catch (e) {
    const code = (e as { code?: string } | null)?.code;
    result.outcome = "failed";
    result.message = code === "P2002" ? "Slug, SKU or PID was taken by a concurrent change" : "Database error while saving this product";
    if (!code) console.error("import product failed", d.handle, e instanceof Error ? e.message : "unknown");
  }
  return result;
}

/** Optimistic stock set: applies the delta against the value we read, retrying once against a fresh read. */
async function setStock(tx: Prisma.TransactionClient, variantId: string, readStock: number, target: number, userId: string) {
  let current = readStock;
  for (let attempt = 0; attempt < 2; attempt++) {
    if (current === target) return;
    const res = await tx.productVariant.updateMany({ where: { id: variantId, stock: current }, data: { stock: target } });
    if (res.count === 1) {
      await tx.inventoryLog.create({ data: { variantId, delta: target - current, reason: "import", note: "Stock set by import", userId, stockAfter: target } });
      return;
    }
    const fresh = await tx.productVariant.findUnique({ where: { id: variantId }, select: { stock: true } });
    if (!fresh) return;
    current = fresh.stock;
  }
  throw new Error("Stock changed concurrently");
}
