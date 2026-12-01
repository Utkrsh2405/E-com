// Markets: country-wise pricing + currency. SERVER ONLY (db, next/headers).
// - Cached reads are tagged 'markets' (revalidateTag('markets','max') after admin writes).
// - getRequestMarket()/detectRequestMarket() read cookies()/headers(): call them under <Suspense> (or after connection()).
// - If NO markets exist the whole system degrades to the legacy single-currency INR behaviour: a synthetic
//   primary market is returned (isSyntheticMarket() lets callers avoid persisting its fake id).
import { cacheLife, cacheTag } from "next/cache";
import { cookies, headers } from "next/headers";
import type { Market } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { isCountryCode } from "./countries";
import { MARKET_COOKIE, countryFromGeoHeaders, regionsFromAcceptLanguage } from "./detect";
import { resolveVariantPrice as resolvePrice, type ResolvedPrice } from "./pricing";

export { formatMoney, currencyDigits, applyRounding, parseMajor, minorToMajorString, ROUNDING_MODES } from "./pricing";
export type { ResolvedPrice, RoundingMode } from "./pricing";
export { COUNTRIES, INDIAN_STATES, getCountry, countryName, flagEmoji } from "./countries";
export { MARKET_COOKIE, MARKET_BANNER_COOKIE } from "./detect";

export const SYNTHETIC_MARKET_ID = "synthetic-primary";

const SYNTHETIC: Market = {
  id: SYNTHETIC_MARKET_ID,
  name: "India",
  handle: "india",
  countries: ["IN"],
  currency: "INR",
  isPrimary: true,
  isActive: true,
  fxRate: 1,
  priceAdjustmentBp: 0,
  roundingMode: "none",
  includesTax: true,
  createdAt: new Date(0),
  updatedAt: new Date(0),
};

export const isSyntheticMarket = (m: Pick<Market, "id">) => m.id === SYNTHETIC_MARKET_ID;

async function loadActiveMarkets(): Promise<Market[]> {
  "use cache";
  cacheTag("markets");
  cacheLife("minutes");
  try {
    return await db.market.findMany({ where: { isActive: true }, orderBy: [{ isPrimary: "desc" }, { name: "asc" }] });
  } catch {
    // Missing table / DB outage must never take the storefront down: behave as "no markets".
    return [];
  }
}

/** Active markets, primary first. Empty array when none are configured (callers may use the synthetic fallback). */
export async function getActiveMarkets(): Promise<Market[]> {
  return loadActiveMarkets();
}

/** The primary market, or a synthetic INR market when none is configured. */
export async function getPrimaryMarket(): Promise<Market> {
  const all = await loadActiveMarkets();
  return all.find((m) => m.isPrimary) ?? all[0] ?? SYNTHETIC;
}

/** Store base currency = primary market currency (INR when unconfigured). Catalog base prices are in this currency. */
export async function getBaseCurrency(): Promise<string> {
  return (await getPrimaryMarket()).currency;
}

/** The active market serving an ISO2 country, or null. */
export async function getMarketByCountry(iso2: string): Promise<Market | null> {
  const code = iso2.trim().toUpperCase();
  if (!isCountryCode(code)) return null;
  const all = await loadActiveMarkets();
  return all.find((m) => m.countries.includes(code)) ?? null;
}

export type MarketSource = "cookie" | "geo" | "language" | "primary";
export type MarketDetection = {
  market: Market;
  /** The shopper's country (selected, detected, or the primary market's first country). */
  country: string;
  source: MarketSource;
  /** Country suggested by geo headers (even if the shopper chose another one) */
  detectedCountry: string | null;
  /** True when no active markets exist and the synthetic INR market is in use. */
  synthetic: boolean;
};

/** Request-time detection: cookie 'market' > geo headers > Accept-Language region > primary. Needs runtime data. */
export async function detectRequestMarket(): Promise<MarketDetection> {
  const [jar, hdrs, all] = await Promise.all([cookies(), headers(), loadActiveMarkets()]);
  const primary = all.find((m) => m.isPrimary) ?? all[0] ?? SYNTHETIC;
  const synthetic = all.length === 0;
  const byCountry = (c: string) => all.find((m) => m.countries.includes(c)) ?? null;
  const geo = countryFromGeoHeaders((n) => hdrs.get(n));

  const cookieCountry = jar.get(MARKET_COOKIE)?.value?.toUpperCase();
  if (cookieCountry && isCountryCode(cookieCountry)) {
    const m = byCountry(cookieCountry);
    if (m) return { market: m, country: cookieCountry, source: "cookie", detectedCountry: geo, synthetic };
  }
  if (geo) {
    const m = byCountry(geo);
    if (m) return { market: m, country: geo, source: "geo", detectedCountry: geo, synthetic };
  }
  for (const region of regionsFromAcceptLanguage(hdrs.get("accept-language"))) {
    const m = byCountry(region);
    if (m) return { market: m, country: region, source: "language", detectedCountry: geo, synthetic };
  }
  return { market: primary, country: geo ?? primary.countries[0] ?? "IN", source: "primary", detectedCountry: geo, synthetic };
}

export async function getRequestMarket(): Promise<{ market: Market; country: string }> {
  const { market, country } = await detectRequestMarket();
  return { market, country };
}

/**
 * Resolve one variant price for a market. Explicit VariantMarketPrice wins; else base x fxRate x (1+adj) with the
 * market's rounding mode. `baseCurrency` defaults to INR (the legacy base); use getVariantPricesForMarket for DB-aware calls.
 */
export function resolveVariantPrice(
  variant: { pricePaise: number; comparePaise: number | null; id: string },
  market: Pick<Market, "currency" | "fxRate" | "priceAdjustmentBp" | "roundingMode" | "isPrimary">,
  explicit?: { pricePaise: number; comparePaise: number | null } | null,
  baseCurrency = "INR",
): ResolvedPrice {
  return resolvePrice(variant, market, explicit, baseCurrency);
}

/** Batch loader: ONE query (variants + their explicit prices for this market). Unknown ids are omitted. Max 1000 ids. */
export async function getVariantPricesForMarket(variantIds: string[], market: Market): Promise<Map<string, ResolvedPrice>> {
  const out = new Map<string, ResolvedPrice>();
  const ids = [...new Set(variantIds)].slice(0, 1000);
  if (!ids.length) return out;
  const baseCurrency = await getBaseCurrency();
  const synthetic = isSyntheticMarket(market);
  const rows = await db.productVariant.findMany({
    where: { id: { in: ids } },
    select: {
      id: true,
      pricePaise: true,
      comparePaise: true,
      marketPrices: synthetic ? false : { where: { marketId: market.id }, select: { pricePaise: true, comparePaise: true }, take: 1 },
    },
  });
  for (const r of rows) {
    const explicit = !synthetic && "marketPrices" in r && Array.isArray(r.marketPrices) ? (r.marketPrices[0] ?? null) : null;
    out.set(r.id, resolvePrice(r, market, explicit, baseCurrency));
  }
  return out;
}
