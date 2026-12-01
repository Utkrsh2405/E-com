import { sanitizeRules, type SegmentRule } from "./segments";

export const PAGE_SIZE = 25;
export const SORTS = ["newest", "spent", "orders", "last_order", "name"] as const;
export type SortKey = (typeof SORTS)[number];

export type CustomerFilters = {
  q: string;
  tag: string;
  spentMin: string; // major units as typed
  spentMax: string;
  ordersMin: string;
  ordersMax: string;
  consent: "" | "yes" | "no";
  country: string;
  state: string;
  last: "" | "30" | "90" | "older90" | "never";
  segment: string;
  sort: SortKey;
  page: number;
};

const s = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const num = (v: string) => (v !== "" && Number.isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : null);

export function parseCustomerFilters(sp: Record<string, string | string[] | undefined>): CustomerFilters {
  const g = (k: string) => (Array.isArray(sp[k]) ? sp[k]![0] : sp[k]);
  const consent = s(g("consent"), 3);
  const last = s(g("last"), 8);
  const sort = s(g("sort"), 12) as SortKey;
  return {
    q: s(g("q"), 80),
    tag: s(g("tag"), 30).toLowerCase(),
    spentMin: s(g("spentMin"), 12),
    spentMax: s(g("spentMax"), 12),
    ordersMin: s(g("ordersMin"), 6),
    ordersMax: s(g("ordersMax"), 6),
    consent: consent === "yes" || consent === "no" ? consent : "",
    country: s(g("country"), 2).toUpperCase(),
    state: s(g("state"), 60),
    last: (["30", "90", "older90", "never"] as const).find((x) => x === last) ?? "",
    segment: s(g("segment"), 40),
    sort: (SORTS as readonly string[]).includes(sort) ? sort : "newest",
    page: Math.max(1, Math.min(10_000, Math.floor(Number(g("page"))) || 1)),
  };
}

/** URL filters -> segment rules (same language as saved segments). Spent bounds are typed in major units. */
export function filtersToRules(f: CustomerFilters, digits = 2): SegmentRule[] {
  const raw: SegmentRule[] = [];
  if (f.tag) raw.push({ field: "tags", op: "has", value: f.tag });
  const sMin = num(f.spentMin);
  const sMax = num(f.spentMax);
  if (sMin !== null) raw.push({ field: "spent", op: "gte", value: Math.round(sMin * 10 ** digits) });
  if (sMax !== null) raw.push({ field: "spent", op: "lte", value: Math.round(sMax * 10 ** digits) });
  const oMin = num(f.ordersMin);
  const oMax = num(f.ordersMax);
  if (oMin !== null) raw.push({ field: "orders", op: "gte", value: Math.floor(oMin) });
  if (oMax !== null) raw.push({ field: "orders", op: "lte", value: Math.floor(oMax) });
  if (f.consent) raw.push({ field: "marketing", op: "is", value: f.consent === "yes" });
  if (f.country) raw.push({ field: "country", op: "eq", value: f.country });
  if (f.state) raw.push({ field: "state", op: "eq", value: f.state });
  if (f.last === "30") raw.push({ field: "last_order_days", op: "within", value: 30 });
  if (f.last === "90") raw.push({ field: "last_order_days", op: "within", value: 90 });
  if (f.last === "older90") raw.push({ field: "last_order_days", op: "older", value: 90 });
  if (f.last === "never") raw.push({ field: "last_order_days", op: "never", value: 0 });
  return sanitizeRules(raw);
}

export function filtersToQuery(f: Partial<CustomerFilters>, extra: Record<string, string> = {}): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(f)) if (k !== "page" && v && !(k === "sort" && v === "newest")) p.set(k, String(v));
  for (const [k, v] of Object.entries(extra)) p.set(k, v);
  return p.toString();
}
