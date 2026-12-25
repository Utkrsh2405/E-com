import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/lib/db";
import { getCollectionProductIds } from "./catalog";
import { parseOptions } from "./options";

export type ProductCardData = {
  id: string;
  title: string;
  slug: string;
  fromPaise: number | null;
  comparePaise: number | null;
  inStock: boolean;
  image: { url: string; alt: string | null } | null;
};

export type ProductDetail = {
  id: string;
  title: string;
  slug: string;
  description: string | null;
  templateId: string | null;
  seo: { title: string | null; description: string | null; canonical: string | null } | null;
  vendor: string | null;
  productType: string | null;
  tags: string[];
  trackInventory: boolean;
  requiresShipping: boolean;
  weightGrams: number | null;
  options: { name: string; values: string[] }[];
  metafields: { key: string; label: string; value: string }[];
  variants: {
    id: string;
    sku: string;
    title: string | null;
    pricePaise: number;
    comparePaise: number | null;
    stock: number;
    allowBackorder: boolean;
    barcode: string | null;
    weightGrams: number | null;
    /** Values for options[0..n] */
    opts: (string | null)[];
    imageMediaId: string | null;
  }[];
  images: { id: string; url: string; alt: string | null; width: number | null; height: number | null }[];
};

export type CollectionDetail = {
  id: string;
  title: string;
  slug: string;
  templateId: string | null;
  type: "MANUAL" | "SMART";
  seo: { title: string | null; description: string | null } | null;
  products: ProductCardData[];
};

function parseMetafields(json: unknown): { key: string; label: string; value: string }[] {
  if (!Array.isArray(json)) return [];
  const out: { key: string; label: string; value: string }[] = [];
  for (const m of json.slice(0, 30)) {
    if (!m || typeof m !== "object") continue;
    const r = m as Record<string, unknown>;
    const value = typeof r.value === "string" || typeof r.value === "number" ? String(r.value).slice(0, 500) : "";
    const key = typeof r.key === "string" ? r.key.slice(0, 60) : "";
    if (!key || !value) continue;
    out.push({ key, label: typeof r.label === "string" && r.label ? r.label.slice(0, 80) : key, value });
  }
  return out;
}

const cardSelect = {
  id: true,
  title: true,
  slug: true,
  variants: { select: { pricePaise: true, comparePaise: true, stock: true } },
  media: {
    orderBy: { position: "asc" as const },
    take: 1,
    select: { media: { select: { url: true, altText: true } } },
  },
};

type CardRow = {
  id: string;
  title: string;
  slug: string;
  variants: { pricePaise: number; comparePaise: number | null; stock: number }[];
  media: { media: { url: string; altText: string | null } }[];
};

function toCard(p: CardRow): ProductCardData {
  const cheapest = [...p.variants].sort((a, b) => a.pricePaise - b.pricePaise)[0];
  const m = p.media[0]?.media;
  return {
    id: p.id,
    title: p.title,
    slug: p.slug,
    fromPaise: cheapest?.pricePaise ?? null,
    comparePaise: cheapest?.comparePaise ?? null,
    inStock: p.variants.some((v) => v.stock > 0),
    image: m ? { url: m.url, alt: m.altText } : null,
  };
}

export async function getActiveProducts(limit?: number): Promise<ProductCardData[]> {
  "use cache";
  cacheTag("products");
  cacheLife("minutes");
  const rows = await db.product.findMany({
    where: { status: "ACTIVE" },
    orderBy: { createdAt: "desc" },
    select: cardSelect,
    ...(limit && Number.isInteger(limit) && limit > 0 ? { take: limit } : {}),
  });
  return rows.map(toCard);
}

export async function getProductBySlug(slug: string): Promise<ProductDetail | null> {
  "use cache";
  cacheTag("products", `product:${slug}`);
  cacheLife("minutes");
  const p = await db.product.findFirst({
    where: { slug, status: "ACTIVE" },
    select: {
      id: true,
      title: true,
      slug: true,
      description: true,
      templateId: true,
      vendor: true,
      productType: true,
      tags: true,
      trackInventory: true,
      requiresShipping: true,
      weightGrams: true,
      options: true,
      metafields: true,
      seoMeta: { select: { title: true, description: true, canonical: true } },
      variants: {
        orderBy: [{ position: "asc" }, { pricePaise: "asc" }],
        select: {
          id: true,
          sku: true,
          title: true,
          pricePaise: true,
          comparePaise: true,
          stock: true,
          allowBackorder: true,
          barcode: true,
          weightGrams: true,
          option1: true,
          option2: true,
          option3: true,
          imageMediaId: true,
        },
      },
      media: {
        orderBy: { position: "asc" },
        select: { media: { select: { id: true, url: true, altText: true, width: true, height: true } } },
      },
    },
  });
  if (!p) return null;
  const options = parseOptions(p.options, p.variants);
  return {
    id: p.id,
    title: p.title,
    slug: p.slug,
    description: p.description,
    templateId: p.templateId,
    seo: p.seoMeta,
    vendor: p.vendor,
    productType: p.productType,
    tags: p.tags,
    trackInventory: p.trackInventory,
    requiresShipping: p.requiresShipping,
    weightGrams: p.weightGrams,
    options,
    metafields: parseMetafields(p.metafields),
    variants: p.variants.map((v) => ({
      id: v.id,
      sku: v.sku,
      title: v.title,
      pricePaise: v.pricePaise,
      comparePaise: v.comparePaise,
      stock: v.stock,
      allowBackorder: v.allowBackorder,
      barcode: v.barcode,
      weightGrams: v.weightGrams,
      opts: [v.option1, v.option2, v.option3].slice(0, options.length),
      imageMediaId: v.imageMediaId,
    })),
    images: p.media.map((m) => ({ id: m.media.id, url: m.media.url, alt: m.media.altText, width: m.media.width, height: m.media.height })),
  };
}

export async function getCollectionBySlug(slug: string): Promise<CollectionDetail | null> {
  "use cache";
  cacheTag("collections", "products", `collection:${slug}`);
  cacheLife("minutes");
  const c = await db.collection.findUnique({
    where: { slug },
    select: {
      id: true,
      title: true,
      slug: true,
      templateId: true,
      type: true,
      seoMeta: { select: { title: true, description: true } },
      products: {
        where: { product: { status: "ACTIVE" } },
        orderBy: { sortOrder: "asc" },
        select: { product: { select: cardSelect } },
      },
    },
  });
  if (!c) return null;
  let products = c.products.map((pc) => toCard(pc.product));
  if (c.type === "SMART") {
    // Smart collections are evaluated from their rules; tolerant fallback to any stored rows.
    const ids = await getCollectionProductIds(slug);
    if (ids && ids.length) {
      const rows = await db.product.findMany({ where: { id: { in: ids }, status: "ACTIVE" }, select: cardSelect });
      const byId = new Map(rows.map((r) => [r.id, r]));
      products = ids.flatMap((id) => {
        const r = byId.get(id);
        return r ? [toCard(r)] : [];
      });
    }
  }
  return { id: c.id, title: c.title, slug: c.slug, templateId: c.templateId, type: c.type, seo: c.seoMeta, products };
}
