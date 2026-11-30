// Pure catalog engine: search scoring, filtering, sorting, facets. No I/O. Prices are already resolved to the
// shopper's market currency (integer minor units); URL price bounds are MAJOR units and converted via `digits`.
import type { CatalogParams, SortKey } from "./catalog-params";

export type CatalogVariant = {
  id: string;
  price: number;
  compare: number | null;
  stock: number;
  backorder: boolean;
  /** Values for Product.options[0..2] */
  opts: (string | null)[];
};

export type CatalogProduct = {
  id: string;
  title: string;
  slug: string;
  vendor: string | null;
  productType: string | null;
  tags: string[];
  createdAt: number;
  /** Position within the scope (collection sortOrder); 0.. */
  position: number;
  description: string;
  image: { url: string; alt: string | null; width: number | null; height: number | null } | null;
  hoverImage: { url: string; alt: string | null } | null;
  options: { name: string; values: string[] }[];
  trackInventory: boolean;
  variants: CatalogVariant[];
  /** Units sold (recent), for best-selling. */
  units: number;
  rating: { avg: number; count: number } | null;
};

export const variantAvailable = (v: CatalogVariant, track = true) => !track || v.backorder || v.stock > 0;
export const productAvailable = (p: CatalogProduct) => p.variants.some((v) => variantAvailable(v, p.trackInventory));
export const minPrice = (p: CatalogProduct) => (p.variants.length ? Math.min(...p.variants.map((v) => v.price)) : Infinity);

const norm = (s: string) => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
const tokens = (q: string) => norm(q).split(/[^a-z0-9ऀ-ॿ]+/).filter(Boolean).slice(0, 8);

/** 0 = no match. Every query token must match somewhere (AND), title weighs most. */
export function searchScore(p: Pick<CatalogProduct, "title" | "vendor" | "productType" | "tags" | "description">, q: string): number {
  const toks = tokens(q);
  if (!toks.length) return 1;
  const title = norm(p.title);
  const words = title.split(/[^a-z0-9ऀ-ॿ]+/);
  const meta = norm(`${p.vendor ?? ""} ${p.productType ?? ""}`);
  const tags = norm(p.tags.join(" "));
  const desc = norm(p.description);
  let score = 0;
  for (const t of toks) {
    let s = 0;
    if (words.includes(t)) s = 10;
    else if (words.some((w) => w.startsWith(t))) s = 8;
    else if (title.includes(t)) s = 6;
    else if (meta.includes(t)) s = 4;
    else if (tags.includes(t)) s = 3;
    else if (desc.includes(t)) s = 1;
    if (!s) return 0;
    score += s;
  }
  if (title.startsWith(toks[0])) score += 3;
  return score;
}

const digitsFactor = (digits: number) => 10 ** Math.max(0, Math.min(4, digits));

export type FacetKey = "vendor" | "type" | "tag" | "price" | "avail" | "options";

const ci = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** Does the product satisfy the params? `skip` disables facets (for disjunctive facet counts). */
export function matchesFilters(p: CatalogProduct, f: CatalogParams, digits: number, skip?: ReadonlySet<FacetKey>): boolean {
  if (!skip?.has("vendor") && f.vendors.length && !(p.vendor && f.vendors.some((v) => ci(v, p.vendor as string)))) return false;
  if (!skip?.has("type") && f.types.length && !(p.productType && f.types.some((v) => ci(v, p.productType as string)))) return false;
  if (!skip?.has("tag") && f.tags.length && !f.tags.some((t) => p.tags.some((x) => ci(x, t)))) return false;

  const checkPrice = !skip?.has("price") && (f.min !== null || f.max !== null);
  const checkAvail = !skip?.has("avail") && f.inStock;
  const optEntries = skip?.has("options") ? [] : Object.entries(f.options);
  if (!checkPrice && !checkAvail && !optEntries.length) return true;

  const k = digitsFactor(digits);
  const minMinor = f.min === null ? -Infinity : Math.round(f.min * k);
  const maxMinor = f.max === null ? Infinity : Math.round(f.max * k);
  const idx = optEntries.map(([name]) => p.options.findIndex((o) => ci(o.name, name)));
  if (idx.some((i) => i < 0)) return false;
  // One variant must satisfy ALL selected options + price + availability together.
  return p.variants.some((v) => {
    if (checkPrice && (v.price < minMinor || v.price > maxMinor)) return false;
    if (checkAvail && !variantAvailable(v, p.trackInventory)) return false;
    return optEntries.every(([, vals], j) => {
      const have = v.opts[idx[j]];
      return have != null && vals.some((x) => ci(x, have));
    });
  });
}

export function sortProducts<T extends CatalogProduct>(list: T[], sort: SortKey, scores?: Map<string, number>): T[] {
  const out = [...list];
  const byId = (a: T, b: T) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const cmp: Record<SortKey, (a: T, b: T) => number> = {
    relevance: (a, b) => (scores?.get(b.id) ?? 0) - (scores?.get(a.id) ?? 0) || b.units - a.units,
    featured: (a, b) => a.position - b.position || b.createdAt - a.createdAt,
    newest: (a, b) => b.createdAt - a.createdAt,
    "price-asc": (a, b) => minPrice(a) - minPrice(b),
    "price-desc": (a, b) => minPrice(b) - minPrice(a),
    "best-selling": (a, b) => b.units - a.units || b.createdAt - a.createdAt,
    "title-asc": (a, b) => a.title.localeCompare(b.title, "en", { sensitivity: "base", numeric: true }),
  };
  return out.sort((a, b) => cmp[sort](a, b) || byId(a, b));
}

export type FacetValue = { value: string; count: number };
export type Facets = {
  vendors: FacetValue[];
  types: FacetValue[];
  tags: FacetValue[];
  options: { name: string; values: FacetValue[] }[];
  /** Major units (floor/ceil) over the unfiltered-by-price result set; null when nothing priced. */
  price: { min: number; max: number } | null;
  availability: { in: number; out: number };
};

function tally(values: (string | null | undefined)[]): FacetValue[] {
  const m = new Map<string, FacetValue>();
  for (const raw of values) {
    if (!raw) continue;
    const key = raw.toLowerCase();
    const cur = m.get(key);
    if (cur) cur.count++;
    else m.set(key, { value: raw, count: 1 });
  }
  return [...m.values()].sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
}

/** Disjunctive facet counts: each facet is counted over products matching every OTHER active filter. */
export function computeFacets(products: CatalogProduct[], f: CatalogParams, digits: number): Facets {
  const sub = (skip: FacetKey) => products.filter((p) => matchesFilters(p, f, digits, new Set([skip])));
  const forVendor = sub("vendor");
  const forType = sub("type");
  const forTag = sub("tag");
  const forPrice = sub("price");
  const forAvail = sub("avail");
  const forOpts = sub("options");

  const optMap = new Map<string, { name: string; vals: string[] }>();
  for (const p of forOpts) {
    p.options.forEach((o, i) => {
      const key = o.name.toLowerCase();
      const entry = optMap.get(key) ?? { name: o.name, vals: [] };
      for (const v of p.variants) if (v.opts[i]) entry.vals.push(v.opts[i] as string);
      optMap.set(key, entry);
    });
  }
  // Count products (not variants) per option value.
  const options = [...optMap.values()].map(({ name, vals }) => {
    const perProduct = new Map<string, number>();
    const unique = [...new Set(vals.map((v) => v.toLowerCase()))];
    for (const u of unique) perProduct.set(u, 0);
    for (const p of forOpts) {
      const i = p.options.findIndex((o) => ci(o.name, name));
      if (i < 0) continue;
      const seen = new Set<string>();
      for (const v of p.variants) {
        const val = v.opts[i];
        if (val && !seen.has(val.toLowerCase())) {
          seen.add(val.toLowerCase());
          perProduct.set(val.toLowerCase(), (perProduct.get(val.toLowerCase()) ?? 0) + 1);
        }
      }
    }
    const display = new Map<string, string>();
    for (const v of vals) if (!display.has(v.toLowerCase())) display.set(v.toLowerCase(), v);
    return {
      name,
      values: [...perProduct.entries()].map(([k, count]) => ({ value: display.get(k) as string, count })).sort((a, b) => a.value.localeCompare(b.value, "en", { numeric: true })),
    };
  });

  const k = digitsFactor(digits);
  const prices = forPrice.flatMap((p) => p.variants.map((v) => v.price));
  return {
    vendors: tally(forVendor.map((p) => p.vendor)),
    types: tally(forType.map((p) => p.productType)),
    tags: tally(forTag.flatMap((p) => p.tags)).slice(0, 30),
    options,
    price: prices.length ? { min: Math.floor(Math.min(...prices) / k), max: Math.ceil(Math.max(...prices) / k) } : null,
    availability: {
      in: forAvail.filter(productAvailable).length,
      out: forAvail.filter((p) => !productAvailable(p)).length,
    },
  };
}

export type CatalogResult = {
  products: CatalogProduct[];
  total: number;
  page: number;
  pages: number;
  facets: Facets;
};

/** Search + filter + sort + paginate in one pure call. */
export function runCatalog(all: CatalogProduct[], f: CatalogParams, opts: { digits: number; pageSize: number }): CatalogResult {
  let base = all;
  let scores: Map<string, number> | undefined;
  if (f.q) {
    scores = new Map();
    base = all.filter((p) => {
      const s = searchScore(p, f.q);
      if (s > 0) scores?.set(p.id, s);
      return s > 0;
    });
  }
  const facets = computeFacets(base, f, opts.digits);
  const filtered = base.filter((p) => matchesFilters(p, f, opts.digits));
  const sorted = sortProducts(filtered, f.sort, scores);
  const pages = Math.max(1, Math.ceil(sorted.length / opts.pageSize));
  const page = Math.min(f.page, pages);
  return { products: sorted.slice((page - 1) * opts.pageSize, page * opts.pageSize), total: sorted.length, page, pages, facets };
}
