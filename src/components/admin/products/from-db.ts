import { paiseToRupees, TEMPLATE_IDS } from "@/lib/products/schema";
import { normalizeOptions, type ProductOption } from "@/lib/products/variants";
import type { getProduct } from "@/lib/products/queries";
import type { EditorState, Metafield } from "./types";

type DbProduct = NonNullable<Awaited<ReturnType<typeof getProduct>>>;

function isOptions(x: unknown): x is ProductOption[] {
  return Array.isArray(x) && x.every((o) => o && typeof o.name === "string" && Array.isArray(o.values));
}

/** Legacy products stored {size:"M"} in attributes; lift those into real options so editing never drops them. */
function deriveOptions(p: DbProduct): { options: ProductOption[]; slots: Map<string, [string, string, string]> } {
  const slots = new Map<string, [string, string, string]>();
  if (isOptions(p.options) && p.options.length) {
    const options = normalizeOptions(p.options);
    for (const v of p.variants) slots.set(v.id, [v.option1 ?? "", v.option2 ?? "", v.option3 ?? ""]);
    return { options, slots };
  }
  const keys: string[] = [];
  for (const v of p.variants) {
    const a = v.attributes;
    if (a && typeof a === "object" && !Array.isArray(a))
      for (const [k, val] of Object.entries(a)) if (typeof val === "string" && val.trim() && !keys.includes(k)) keys.push(k);
  }
  const used = keys.slice(0, 3);
  const complete = used.length > 0 && p.variants.length > 1 && p.variants.every((v) => {
    const a = (v.attributes ?? {}) as Record<string, unknown>;
    return used.every((k) => typeof a[k] === "string" && (a[k] as string).trim());
  });
  if (!complete) return { options: [], slots };
  const options = normalizeOptions(
    used.map((k) => ({
      name: k.charAt(0).toUpperCase() + k.slice(1),
      values: p.variants.map((v) => String((v.attributes as Record<string, unknown>)[k])),
    })),
  );
  const seen = new Set<string>();
  const unique = p.variants.every((v) => {
    const t = used.map((k) => String((v.attributes as Record<string, unknown>)[k]).toLowerCase()).join("|");
    if (seen.has(t)) return false;
    seen.add(t);
    return true;
  });
  if (!unique || options.length !== used.length) return { options: [], slots };
  for (const v of p.variants) {
    slots.set(v.id, used.map((k) => String((v.attributes as Record<string, unknown>)[k]).trim()).concat(["", "", ""]).slice(0, 3) as [string, string, string]);
  }
  return { options, slots };
}

export function toEditorState(p: DbProduct, templateFallback = "default"): EditorState {
  const { options, slots } = deriveOptions(p);
  const tpl = (TEMPLATE_IDS as readonly string[]).includes(p.templateId ?? "") ? p.templateId! : templateFallback;
  const metafields = Array.isArray(p.metafields) ? (p.metafields as unknown as Metafield[]).filter((m) => m && typeof m.key === "string") : [];
  return {
    id: p.id,
    title: p.title,
    slug: p.slug,
    description: p.description ?? "",
    status: p.status,
    templateId: tpl,
    publishedAt: p.publishedAt ? p.publishedAt.toISOString() : "",
    vendor: p.vendor ?? "",
    productType: p.productType ?? "",
    tags: p.tags,
    collectionIds: p.collections.map((c) => c.collectionId),
    pid: p.pid ?? "",
    hsnCode: p.hsnCode ?? "",
    weight: p.weightGrams != null ? String(p.weightGrams) : "",
    requiresShipping: p.requiresShipping,
    trackInventory: p.trackInventory,
    options,
    media: p.media.map((m) => ({
      mediaId: m.mediaId, url: m.media.url, alt: m.media.altText ?? "", width: m.media.width, height: m.media.height, sizeBytes: m.media.sizeBytes,
    })),
    seoTitle: p.seoMeta?.title ?? "",
    seoDescription: p.seoMeta?.description ?? "",
    metafields: metafields.map((m) => ({ key: m.key, label: m.label ?? m.key, type: m.type ?? "text", value: String(m.value ?? "") })),
    variants: p.variants.map((v) => {
      const s = slots.get(v.id) ?? ["", "", ""];
      return {
        key: v.id,
        id: v.id,
        sku: v.sku,
        price: paiseToRupees(v.pricePaise),
        compare: paiseToRupees(v.comparePaise),
        cost: paiseToRupees(v.costPaise),
        stock: String(v.stock),
        stockOrig: String(v.stock),
        barcode: v.barcode ?? "",
        weight: v.weightGrams != null ? String(v.weightGrams) : "",
        option1: s[0] || null,
        option2: s[1] || null,
        option3: s[2] || null,
        allowBackorder: v.allowBackorder,
        imageMediaId: v.imageMediaId,
        market: Object.fromEntries(
          v.marketPrices.map((m) => [m.marketId, { price: paiseToRupees(m.pricePaise), compare: paiseToRupees(m.comparePaise) }]),
        ),
      };
    }),
  };
}
