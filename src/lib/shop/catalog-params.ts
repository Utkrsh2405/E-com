// Pure: URL <-> catalog filter state. Everything from the URL is untrusted: validate, clamp, never throw.

export const SORT_KEYS = ["relevance", "featured", "newest", "price-asc", "price-desc", "best-selling", "title-asc"] as const;
export type SortKey = (typeof SORT_KEYS)[number];

export const SORT_LABELS: Record<SortKey, string> = {
  relevance: "Most relevant",
  featured: "Featured",
  newest: "Newest",
  "price-asc": "Price: low to high",
  "price-desc": "Price: high to low",
  "best-selling": "Best selling",
  "title-asc": "Alphabetically, A-Z",
};

export const PAGE_SIZE = 24;
export const MAX_PAGE = 500;
const MAX_Q = 100;
const MAX_VALUES = 20;
const MAX_OPTION_NAMES = 3;
const MAX_VALUE_LEN = 80;
const OPT_PREFIX = "opt.";

export type CatalogParams = {
  q: string;
  sort: SortKey;
  page: number;
  /** Price bounds in MAJOR units of the shopper's currency (e.g. rupees). */
  min: number | null;
  max: number | null;
  vendors: string[];
  types: string[];
  tags: string[];
  options: Record<string, string[]>;
  inStock: boolean;
};

export type RawSearchParams = Record<string, string | string[] | undefined>;

const arr = (v: string | string[] | undefined): string[] => (Array.isArray(v) ? v : v === undefined ? [] : [v]);
const CONTROL = /[\u0000-\u001f\u007f]/;

function cleanText(s: string, max: number): string | null {
  const t = s.normalize("NFKC").trim();
  if (!t || t.length > max || CONTROL.test(t)) return null;
  return t;
}

function cleanList(v: string | string[] | undefined, max = MAX_VALUE_LEN): string[] {
  const out: string[] = [];
  for (const raw of arr(v)) {
    const t = cleanText(raw, max);
    if (t && !out.includes(t)) out.push(t);
    if (out.length >= MAX_VALUES) break;
  }
  return out;
}

function parseMoney(v: string | string[] | undefined): number | null {
  const s = arr(v)[0];
  if (!s || s.length > 14) return null;
  if (!/^\d+(\.\d{1,3})?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 && n <= 1_000_000_000 ? n : null;
}

export function isSortKey(v: unknown): v is SortKey {
  return typeof v === "string" && (SORT_KEYS as readonly string[]).includes(v);
}

export function parseCatalogParams(sp: RawSearchParams, opts: { defaultSort?: SortKey } = {}): CatalogParams {
  const q = cleanText(arr(sp.q)[0] ?? "", MAX_Q) ?? "";
  const sortRaw = arr(sp.sort)[0];
  let sort: SortKey = isSortKey(sortRaw) ? sortRaw : (opts.defaultSort ?? (q ? "relevance" : "featured"));
  if (sort === "relevance" && !q) sort = "featured";
  const pageN = parseInt(arr(sp.page)[0] ?? "", 10);
  const page = Number.isFinite(pageN) ? Math.min(Math.max(pageN, 1), MAX_PAGE) : 1;
  let min = parseMoney(sp.min);
  let max = parseMoney(sp.max);
  if (min !== null && max !== null && min > max) [min, max] = [max, min];

  const options: Record<string, string[]> = {};
  let names = 0;
  for (const key of Object.keys(sp)) {
    if (!key.startsWith(OPT_PREFIX)) continue;
    const name = cleanText(key.slice(OPT_PREFIX.length), 40);
    if (!name || name === "__proto__" || Object.hasOwn(options, name)) continue;
    const vals = cleanList(sp[key]);
    if (!vals.length) continue;
    if (++names > MAX_OPTION_NAMES) break;
    options[name] = vals;
  }

  return {
    q,
    sort,
    page,
    min,
    max,
    vendors: cleanList(sp.vendor),
    types: cleanList(sp.type),
    tags: cleanList(sp.tag),
    options,
    inStock: arr(sp.avail)[0] === "in",
  };
}

/** Serialise state back to a query string (no leading "?"; empty string for defaults). Round-trips parseCatalogParams. */
export function toCatalogQuery(p: CatalogParams, opts: { defaultSort?: SortKey } = {}): string {
  const u = new URLSearchParams();
  if (p.q) u.set("q", p.q);
  const def = opts.defaultSort ?? (p.q ? "relevance" : "featured");
  if (p.sort !== def) u.set("sort", p.sort);
  if (p.min !== null) u.set("min", String(p.min));
  if (p.max !== null) u.set("max", String(p.max));
  for (const v of p.vendors) u.append("vendor", v);
  for (const v of p.types) u.append("type", v);
  for (const v of p.tags) u.append("tag", v);
  for (const [name, vals] of Object.entries(p.options)) for (const v of vals) u.append(OPT_PREFIX + name, v);
  if (p.inStock) u.set("avail", "in");
  if (p.page > 1) u.set("page", String(p.page));
  return u.toString();
}

/** Any filter (not q/sort/page) active? */
export function hasActiveFilters(p: CatalogParams): boolean {
  return p.min !== null || p.max !== null || p.vendors.length > 0 || p.types.length > 0 || p.tags.length > 0 || p.inStock || Object.keys(p.options).length > 0;
}

export type ActiveChip = { key: string; label: string; remove: CatalogParams };

/** Chips for the "active filters" row; `remove` is the state with that single filter cleared (page reset). */
export function activeChips(p: CatalogParams, fmt: (major: number) => string = String): ActiveChip[] {
  const chips: ActiveChip[] = [];
  const base = { ...p, page: 1 };
  if (p.min !== null || p.max !== null) {
    const label = p.min !== null && p.max !== null ? `${fmt(p.min)} - ${fmt(p.max)}` : p.min !== null ? `From ${fmt(p.min)}` : `Up to ${fmt(p.max as number)}`;
    chips.push({ key: "price", label, remove: { ...base, min: null, max: null } });
  }
  for (const v of p.vendors) chips.push({ key: `vendor:${v}`, label: v, remove: { ...base, vendors: p.vendors.filter((x) => x !== v) } });
  for (const v of p.types) chips.push({ key: `type:${v}`, label: v, remove: { ...base, types: p.types.filter((x) => x !== v) } });
  for (const v of p.tags) chips.push({ key: `tag:${v}`, label: v, remove: { ...base, tags: p.tags.filter((x) => x !== v) } });
  for (const [name, vals] of Object.entries(p.options)) {
    for (const v of vals) {
      const rest = vals.filter((x) => x !== v);
      const options = { ...p.options };
      if (rest.length) options[name] = rest;
      else delete options[name];
      chips.push({ key: `opt:${name}:${v}`, label: `${name}: ${v}`, remove: { ...base, options } });
    }
  }
  if (p.inStock) chips.push({ key: "avail", label: "In stock", remove: { ...base, inStock: false } });
  return chips;
}
