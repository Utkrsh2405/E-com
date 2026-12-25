// Storefront price resolution on top of the markets contract. Server only. Degrades to the legacy INR single-market
// behaviour when the markets module throws (missing tables, DB outage) so pages never crash.
import { cache } from "react";
import type { Market } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { getBaseCurrency, getRequestMarket, isSyntheticMarket, resolveVariantPrice, type ResolvedPrice } from "@/lib/markets";
import { currencyDigits } from "@/lib/markets/pricing";

const FALLBACK: Market = {
  id: "synthetic-primary",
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

export type ShopPricing = {
  market: Market;
  country: string;
  baseCurrency: string;
  currency: string;
  digits: number;
  taxIncluded: boolean;
  explicit: Map<string, { pricePaise: number; comparePaise: number | null }>;
};

/** Runtime (cookies/headers): call under Suspense. */
export const getShopPricing = cache(async (): Promise<ShopPricing> => {
  let market = FALLBACK;
  let country = "IN";
  let baseCurrency = "INR";
  try {
    const r = await getRequestMarket();
    market = r.market;
    country = r.country;
    baseCurrency = await getBaseCurrency();
  } catch {
    /* keep fallback */
  }
  const explicit = new Map<string, { pricePaise: number; comparePaise: number | null }>();
  if (!isSyntheticMarket(market) && !market.isPrimary) {
    try {
      const rows = await db.variantMarketPrice.findMany({ where: { marketId: market.id }, select: { variantId: true, pricePaise: true, comparePaise: true } });
      for (const r of rows) explicit.set(r.variantId, { pricePaise: r.pricePaise, comparePaise: r.comparePaise });
    } catch {
      /* converted prices only */
    }
  }
  return { market, country, baseCurrency, currency: market.currency, digits: currencyDigits(market.currency), taxIncluded: market.includesTax, explicit };
});

export function priceVariant(
  sp: ShopPricing,
  v: { id: string; pricePaise: number; comparePaise: number | null },
): ResolvedPrice {
  return resolveVariantPrice(v, sp.market, sp.explicit.get(v.id) ?? null, sp.baseCurrency);
}
