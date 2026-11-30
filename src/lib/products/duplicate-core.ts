import { randomBytes } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { slugify } from "./schema";
import { uniqueSlug } from "./save-core";

/** Clone a product as a DRAFT (stock reset to 0, no PID, new SKUs). Returns null if the source is missing. */
export async function duplicateProductById(id: string): Promise<{ id: string; slug: string } | null> {
  const src = await db.product.findUnique({
    where: { id },
    include: {
      variants: { orderBy: { position: "asc" }, include: { marketPrices: true } },
      media: true,
      collections: true,
      seoMeta: true,
    },
  });
  if (!src) return null;
  const slug = await uniqueSlug(slugify(`${src.slug}-copy`));
  const suffix = () => randomBytes(3).toString("hex").toUpperCase();

  return db.$transaction(async (tx) => {
    const copy = await tx.product.create({
      data: {
        title: `Copy of ${src.title}`.slice(0, 200),
        slug,
        description: src.description,
        status: "DRAFT",
        templateId: src.templateId,
        vendor: src.vendor,
        productType: src.productType,
        tags: src.tags,
        options: src.options ?? Prisma.DbNull,
        metafields: src.metafields ?? Prisma.DbNull,
        hsnCode: src.hsnCode,
        weightGrams: src.weightGrams,
        requiresShipping: src.requiresShipping,
        trackInventory: src.trackInventory,
        ...(src.seoMeta ? { seoMeta: { create: { title: src.seoMeta.title, description: src.seoMeta.description } } } : {}),
      },
      select: { id: true, slug: true },
    });
    for (const v of src.variants) {
      await tx.productVariant.create({
        data: {
          productId: copy.id,
          sku: `${v.sku.slice(0, 50)}-C${suffix()}`,
          title: v.title,
          pricePaise: v.pricePaise,
          comparePaise: v.comparePaise,
          costPaise: v.costPaise,
          stock: 0,
          attributes: v.attributes ?? undefined,
          barcode: null,
          weightGrams: v.weightGrams,
          option1: v.option1,
          option2: v.option2,
          option3: v.option3,
          allowBackorder: v.allowBackorder,
          position: v.position,
          imageMediaId: v.imageMediaId,
          marketPrices: {
            create: v.marketPrices.map((m) => ({ marketId: m.marketId, pricePaise: m.pricePaise, comparePaise: m.comparePaise })),
          },
        },
      });
    }
    if (src.media.length) await tx.productMedia.createMany({ data: src.media.map((m) => ({ productId: copy.id, mediaId: m.mediaId, position: m.position })) });
    if (src.collections.length) await tx.productCollection.createMany({ data: src.collections.map((c) => ({ productId: copy.id, collectionId: c.collectionId, sortOrder: c.sortOrder })) });
    return copy;
  });
}
