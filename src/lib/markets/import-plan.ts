// Pure planner for price-list CSV imports: validates every row and computes a diff. No I/O.
import { parseCsv, unsafeCell } from "./csv";
import { parseMajor } from "./pricing";

export type PlanMarket = { id: string; handle: string; currency: string; isPrimary: boolean };
export type PlanVariant = { id: string; sku: string };
export type ExistingPrice = { pricePaise: number; comparePaise: number | null };

export type PlanItem = {
  line: number;
  sku: string;
  market: string;
  variantId?: string;
  marketId?: string;
  currency?: string;
  action: "create" | "update" | "remove" | "unchanged" | "error";
  oldPrice?: number | null;
  oldCompare?: number | null;
  newPrice?: number | null;
  newCompare?: number | null;
  error?: string;
};

export type Plan = {
  items: PlanItem[];
  counts: Record<PlanItem["action"], number>;
  fatal?: string;
};

const HEADER_ALIASES: Record<string, string> = {
  sku: "sku",
  market: "market",
  market_handle: "market",
  handle: "market",
  price: "price",
  compare_price: "compare",
  compare: "compare",
  compare_at_price: "compare",
};

export function planPriceImport(
  csv: string,
  ctx: {
    markets: PlanMarket[];
    variantsBySku: Map<string, PlanVariant>;
    existing: Map<string, ExistingPrice>; // key `${variantId}:${marketId}`
  },
): Plan {
  const empty = { create: 0, update: 0, remove: 0, unchanged: 0, error: 0 };
  let rows: string[][];
  try {
    rows = parseCsv(csv);
  } catch (e) {
    return { items: [], counts: empty, fatal: e instanceof Error ? e.message : "Invalid CSV" };
  }
  if (rows.length < 2) return { items: [], counts: empty, fatal: "The file needs a header row and at least one data row." };

  const col: Record<string, number> = {};
  rows[0].forEach((h, i) => {
    const key = HEADER_ALIASES[h.trim().toLowerCase().replace(/[\s-]+/g, "_")];
    if (key && col[key] === undefined) col[key] = i;
  });
  for (const need of ["sku", "market", "price"]) {
    if (col[need] === undefined) return { items: [], counts: empty, fatal: `Missing required column "${need}". Expected: sku, market, price, compare_price.` };
  }

  const byHandle = new Map(ctx.markets.map((m) => [m.handle.toLowerCase(), m]));
  const seen = new Set<string>();
  const items: PlanItem[] = [];

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    const line = r + 1;
    const sku = unsafeCell((row[col.sku] ?? "").trim());
    const handle = (row[col.market] ?? "").trim().toLowerCase();
    const priceRaw = (row[col.price] ?? "").trim();
    const compareRaw = col.compare !== undefined ? (row[col.compare] ?? "").trim() : "";
    const base: PlanItem = { line, sku, market: handle, action: "error" };
    const fail = (error: string) => items.push({ ...base, error });

    if (!sku) { fail("Missing sku"); continue; }
    const variant = ctx.variantsBySku.get(sku);
    if (!variant) { fail(`Unknown SKU "${sku.slice(0, 60)}"`); continue; }
    const market = byHandle.get(handle);
    if (!market) { fail(`Unknown market "${handle.slice(0, 40)}"`); continue; }
    if (market.isPrimary) { fail("Primary market uses the variant base price (edit it in the catalog)"); continue; }
    const key = `${variant.id}:${market.id}`;
    if (seen.has(key)) { fail("Duplicate sku + market in file"); continue; }
    seen.add(key);

    const old = ctx.existing.get(key) ?? null;
    const common = { ...base, variantId: variant.id, marketId: market.id, currency: market.currency, oldPrice: old?.pricePaise ?? null, oldCompare: old?.comparePaise ?? null };

    if (priceRaw === "") {
      // blank price = remove the explicit override (fall back to automatic conversion)
      items.push({ ...common, action: old ? "remove" : "unchanged", newPrice: null, newCompare: null });
      continue;
    }
    const price = parseMajor(priceRaw, market.currency);
    if (price === null || price <= 0) { items.push({ ...common, error: `Invalid price "${priceRaw.slice(0, 20)}" for ${market.currency}` }); continue; }
    let compare: number | null = null;
    if (compareRaw !== "") {
      compare = parseMajor(compareRaw, market.currency);
      if (compare === null) { items.push({ ...common, error: `Invalid compare price "${compareRaw.slice(0, 20)}"` }); continue; }
      if (compare <= price) { items.push({ ...common, error: "Compare price must be greater than price" }); continue; }
    }
    const action = !old ? "create" : old.pricePaise === price && old.comparePaise === compare ? "unchanged" : "update";
    items.push({ ...common, action, newPrice: price, newCompare: compare });
  }

  const counts = { ...empty };
  for (const it of items) counts[it.action]++;
  return { items, counts };
}
