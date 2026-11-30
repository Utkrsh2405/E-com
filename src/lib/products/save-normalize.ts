import { rupeesToPaise, validateMetafieldValue, type ProductInput } from "./schema";
import { normalizeTags } from "./tags";
import { normalizeOptions, validateVariantOptions, variantTitle, type ProductOption } from "./variants";

export type NormalizedVariant = {
  id?: string;
  key: string;
  sku: string;
  title: string | null;
  pricePaise: number;
  comparePaise: number | null;
  costPaise: number | null;
  stock: number;
  stockOrig?: number;
  barcode: string | null;
  weightGrams: number | null;
  option1: string | null;
  option2: string | null;
  option3: string | null;
  allowBackorder: boolean;
  imageMediaId: string | null;
  position: number;
  attributes: Record<string, string> | null;
  market: { marketId: string; pricePaise: number; comparePaise: number | null }[];
};

export type NormalizedProduct = {
  tags: string[];
  options: ProductOption[];
  metafields: { key: string; label: string; type: string; value: string }[];
  weightGrams: number | null;
  variants: NormalizedVariant[];
};

export type NormalizeResult =
  | { ok: true; data: NormalizedProduct }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

const fail = (error: string, path?: string): NormalizeResult => ({ ok: false, error, fieldErrors: path ? { [path]: error } : undefined });
const optPaise = (s: string) => (s === "" ? null : rupeesToPaise(s));

/** Cross-field validation + conversion of the zod-parsed payload into DB-ready values. Pure. */
export function normalizeProduct(d: ProductInput, activeMarketIds: ReadonlySet<string>): NormalizeResult {
  const options = normalizeOptions(d.options);
  const slots = d.variants.map((v) => ({ option1: v.option1, option2: v.option2, option3: v.option3 }));
  const optErr = validateVariantOptions(options, slots);
  if (optErr) return fail(optErr, "variants");

  const mediaIds = new Set<string>();
  for (const m of d.media) {
    if (mediaIds.has(m.mediaId)) return fail("Duplicate image in gallery", "media");
    mediaIds.add(m.mediaId);
  }

  const metaKeys = new Set<string>();
  for (const [i, m] of d.metafields.entries()) {
    if (metaKeys.has(m.key)) return fail(`Duplicate metafield key "${m.key}"`, `metafields.${i}.key`);
    metaKeys.add(m.key);
    const e = validateMetafieldValue(m.type, m.value);
    if (e) return fail(e, `metafields.${i}.value`);
  }

  const skus = new Set<string>();
  const ids = new Set<string>();
  const variants: NormalizedVariant[] = [];
  for (const [i, v] of d.variants.entries()) {
    const p = (f: string) => `variants.${i}.${f}`;
    if (skus.has(v.sku.toLowerCase())) return fail(`Duplicate SKU "${v.sku}"`, p("sku"));
    skus.add(v.sku.toLowerCase());
    if (v.id) {
      if (ids.has(v.id)) return fail("Duplicate variant id");
      ids.add(v.id);
    }
    const pricePaise = rupeesToPaise(v.price);
    if (pricePaise === null) return fail("Invalid price", p("price"));
    const comparePaise = optPaise(v.compare);
    if (v.compare !== "" && comparePaise === null) return fail("Invalid compare price", p("compare"));
    const costPaise = optPaise(v.cost);
    if (v.cost !== "" && costPaise === null) return fail("Invalid cost", p("cost"));
    if (v.imageMediaId && !mediaIds.has(v.imageMediaId)) return fail("Variant image must be one of the product images", p("image"));

    const market: NormalizedVariant["market"] = [];
    for (const [marketId, cell] of Object.entries(v.market)) {
      if (cell.price === "" && cell.compare === "") continue;
      if (!activeMarketIds.has(marketId)) return fail("Unknown or inactive market", p("market"));
      const mp = optPaise(cell.price);
      const mc = optPaise(cell.compare);
      if (cell.price === "") return fail("Enter a market price (or clear the compare-at price)", p("market"));
      if (mp === null || (cell.compare !== "" && mc === null)) return fail("Invalid market price", p("market"));
      market.push({ marketId, pricePaise: mp, comparePaise: mc });
    }

    const values = [v.option1, v.option2, v.option3].slice(0, options.length).map((x, k) => {
      // canonicalize casing to the option's declared value
      const hit = options[k].values.find((o) => o.toLowerCase() === x.trim().toLowerCase());
      return hit ?? x.trim();
    });
    const attributes = options.length
      ? Object.fromEntries(options.map((o, k) => [o.name.toLowerCase().replace(/[^a-z0-9]+/g, "_"), values[k]]))
      : null;
    variants.push({
      id: v.id,
      key: v.key ?? String(i),
      sku: v.sku,
      title: options.length ? variantTitle(values) : null,
      pricePaise,
      comparePaise,
      costPaise,
      stock: v.stock,
      stockOrig: v.stockOrig,
      barcode: v.barcode || null,
      weightGrams: v.weight === "" ? null : Number(v.weight),
      option1: values[0] ?? null,
      option2: values[1] ?? null,
      option3: values[2] ?? null,
      allowBackorder: v.allowBackorder,
      imageMediaId: v.imageMediaId ?? null,
      position: i,
      attributes,
      market,
    });
  }

  return {
    ok: true,
    data: {
      tags: normalizeTags(d.tags),
      options,
      metafields: d.metafields.map((m) => ({ key: m.key, label: m.label || m.key, type: m.type, value: m.value })),
      weightGrams: d.weight === "" ? null : Number(d.weight),
      variants,
    },
  };
}
