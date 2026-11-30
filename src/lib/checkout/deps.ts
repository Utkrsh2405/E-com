import type { Market, Prisma } from "@/generated/prisma/client";

// Soft bindings to modules owned by other areas (markets, discounts, shipping, tax, gift cards, pincode, marketing).
// Each wrapper dynamic-imports the contract module and degrades to a SAFE neutral fallback (base INR market, no
// discount, free flat shipping, no tax) if the module is missing or throws, so cart/checkout never hard-crash while
// another area is being integrated. Fallbacks never invent money: they only remove optional charges/discounts.

export type MarketLike = Market;
export type ResolvedPrice = { pricePaise: number; comparePaise: number | null; currency: string; source: string };
export type ShippingOption = {
  rateId: string;
  name: string;
  pricePaise: number;
  free: boolean;
  etaText: string | null;
  codAvailable: boolean;
  codFeePaise: number;
};
export type ShippingInput = {
  country: string;
  state?: string | null;
  postalCode?: string | null;
  subtotalPaise: number;
  weightGrams: number;
  currency: string;
  cod?: boolean;
};
export type AppliedDiscount = {
  discountId: string;
  code: string | null;
  title: string;
  type: string;
  amountPaise: number;
  target: "order" | "shipping" | "lines";
};
export type DiscountInput = {
  lines: { variantId: string; productId: string; collectionIds: string[]; unitPaise: number; quantity: number }[];
  subtotalPaise: number;
  shippingPaise: number;
  customerEmail?: string | null;
  customerTags?: string[];
  country?: string | null;
  codes: string[];
  isFirstOrder?: boolean;
  now?: Date;
  moneyScale?: number;
};
export type DiscountResult = {
  applied: AppliedDiscount[];
  rejected: { code: string; reason: string }[];
  orderDiscountPaise: number;
  shippingDiscountPaise: number;
  lineDiscounts: Record<string, number>;
};
export type TaxInput = {
  lines: { unitPaise: number; quantity: number; hsnCode?: string | null; productType?: string | null }[];
  shippingPaise: number;
  country: string;
  state?: string | null;
  pricesIncludeTax: boolean;
};
export type TaxResult = {
  taxPaise: number;
  totalExTax: number;
  breakdown: { name: string; ratePct: number; amountPaise: number }[];
};
export type GiftCardInfo = { id: string; code: string; balancePaise: number; currency: string; usable: boolean };

export const FALLBACK_MARKET: MarketLike = {
  id: "fallback-primary",
  name: "Default",
  handle: "default",
  countries: ["IN"],
  currency: "INR",
  isPrimary: true,
  fxRate: null,
  priceAdjustmentBp: 0,
  roundingMode: "none",
  includesTax: true,
  isActive: true,
  createdAt: new Date(0),
  updatedAt: new Date(0),
};

/** True for markets that are not DB rows (fallback / synthetic primary): never stored as Order.marketId. */
export const isRealMarket = (m: Pick<Market, "id">) => !m.id.startsWith("fallback") && !m.id.startsWith("synthetic");

async function soft<T>(label: string, run: () => Promise<T>, fallback: () => T | Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (e) {
    // Only the module/function name is logged: no PII, no input values.
    console.error(`[checkout] ${label} unavailable`, e instanceof Error ? e.message.slice(0, 120) : "unknown");
    return fallback();
  }
}

/** Request-time market (cookie/geo/language). Needs request context: call under Suspense. */
export function requestMarket(): Promise<{ market: MarketLike; country: string }> {
  return soft(
    "markets.getRequestMarket",
    async () => {
      const m = await import("@/lib/markets");
      return (await m.getRequestMarket()) as { market: MarketLike; country: string };
    },
    () => ({ market: FALLBACK_MARKET, country: "IN" }),
  );
}

/** Market that prices an order shipped to `iso2` (falls back to the primary market). */
export function marketForCountry(iso2: string): Promise<MarketLike> {
  return soft(
    "markets.getMarketByCountry",
    async () => {
      const m = await import("@/lib/markets");
      const found = (await m.getMarketByCountry(iso2.toUpperCase())) as MarketLike | null;
      if (found) return found;
      return ((await m.getPrimaryMarket()) as MarketLike | null) ?? FALLBACK_MARKET;
    },
    () => FALLBACK_MARKET,
  );
}

/** Per-variant prices for a market, resolved server-side (explicit > converted > base). */
export function variantPrices(
  variants: { id: string; pricePaise: number; comparePaise: number | null }[],
  market: MarketLike,
): Promise<Map<string, ResolvedPrice>> {
  const base = () =>
    new Map<string, ResolvedPrice>(
      variants.map((v) => [
        v.id,
        { pricePaise: v.pricePaise, comparePaise: v.comparePaise, currency: market.currency, source: "base" },
      ]),
    );
  return soft(
    "markets.getVariantPricesForMarket",
    async () => {
      const m = await import("@/lib/markets");
      const map = (await m.getVariantPricesForMarket(
        variants.map((v) => v.id),
        market,
      )) as Map<string, ResolvedPrice>;
      // Defensive: any variant the module did not return is resolved with the pure function.
      for (const v of variants) {
        if (!map.has(v.id)) map.set(v.id, m.resolveVariantPrice(v, market, null) as ResolvedPrice);
      }
      return map;
    },
    base,
  );
}

export function shippingOptions(input: ShippingInput): Promise<ShippingOption[]> {
  return soft(
    "shipping.getShippingOptions",
    async () => {
      const m = await import("@/lib/shipping/rates");
      return (await m.getShippingOptions(input)) as ShippingOption[];
    },
    () => [
      { rateId: "fallback-standard", name: "Standard shipping", pricePaise: 0, free: true, etaText: null, codAvailable: true, codFeePaise: 0 },
    ],
  );
}

export function evaluateDiscountCodes(input: DiscountInput): Promise<DiscountResult> {
  return soft(
    "discounts.evaluateDiscounts",
    async () => {
      const m = await import("@/lib/discounts/engine");
      return (await m.evaluateDiscounts(input)) as DiscountResult;
    },
    () => ({
      applied: [],
      rejected: input.codes.map((code) => ({ code, reason: "Discounts are temporarily unavailable." })),
      orderDiscountPaise: 0,
      shippingDiscountPaise: 0,
      lineDiscounts: {},
    }),
  );
}

export function calcTax(input: TaxInput): Promise<TaxResult> {
  return soft(
    "tax.calculateTax",
    async () => {
      const m = await import("@/lib/tax/calc");
      // calculateTaxAsync primes the cached rules snapshot (the sync calculateTax returns 0 tax without it).
      return (await m.calculateTaxAsync(input)) as TaxResult;
    },
    () => ({
      taxPaise: 0,
      totalExTax: input.lines.reduce((s, l) => s + l.unitPaise * l.quantity, 0) + input.shippingPaise,
      breakdown: [],
    }),
  );
}

/** Read-only gift card lookup, normalized. `usable` is false for inactive/expired/foreign-currency/empty cards. */
export async function lookupGiftCard(code: string, currency: string): Promise<GiftCardInfo | null> {
  return soft(
    "gift-cards.getGiftCard",
    async () => {
      const m = await import("@/lib/gift-cards");
      const g = (await m.getGiftCard(code)) as {
        id: string;
        code: string;
        balancePaise: number;
        currency?: string;
        isActive?: boolean;
        expiresAt?: Date | string | null;
      } | null;
      if (!g) return null;
      const expired = g.expiresAt ? new Date(g.expiresAt).getTime() < Date.now() : false;
      const cur = g.currency ?? "INR";
      return {
        id: g.id,
        code: g.code,
        balancePaise: Math.max(0, Math.floor(g.balancePaise)),
        currency: cur,
        usable: g.isActive !== false && !expired && cur === currency && g.balancePaise > 0,
      };
    },
    () => null,
  );
}

/** Must run inside the order transaction. Returns the amount actually taken from the card. */
export async function redeemGiftCardTx(
  tx: Prisma.TransactionClient,
  args: { code: string; maxPaise: number; orderId: string; currency?: string },
): Promise<number> {
  const m = await import("@/lib/gift-cards");
  const r = (await m.redeemGiftCard(tx, args)) as { appliedPaise: number };
  return r.appliedPaise;
}

/** Must run inside the order transaction. Throws DiscountLimitError when a limit was hit meanwhile. */
export async function redeemDiscountsTx(
  tx: Prisma.TransactionClient,
  args: { orderId: string; customerEmail?: string | null; applied: { discountId: string; amountPaise: number }[] },
): Promise<void> {
  const m = await import("@/lib/discounts/engine");
  await m.redeemDiscounts(tx, args);
}

export type PincodeInfo = { state: string; city?: string | null };

/** India pincode -> state/city auto-fill (contract: lookupState in src/lib/shipping/pincode.ts). */
export function lookupPincode(pin: string): Promise<PincodeInfo | null> {
  return soft(
    "shipping.lookupState",
    async () => {
      const m = await import("@/lib/shipping/pincode");
      const r = (await m.lookupState(pin)) as string | { state: string; city?: string | null; district?: string | null } | null | undefined;
      if (!r) return null;
      return typeof r === "string" ? { state: r } : { state: r.state, city: r.city ?? r.district ?? null };
    },
    () => null,
  );
}

/** Optional upsell source (src/lib/marketing getCrossSell); normalized to variant ids. */
export function crossSell(variantIds: string[]): Promise<string[]> {
  return soft(
    "marketing.getCrossSell",
    async () => {
      // eslint-disable-next-line @typescript-eslint/ban-ts-comment
      // @ts-ignore optional module (marketing area); absence is handled by soft() fallback
      const m = (await import("@/lib/marketing")) as unknown as { getCrossSell?: (ids: string[]) => Promise<unknown> };
      if (typeof m.getCrossSell !== "function") return [];
      const raw = await m.getCrossSell(variantIds);
      if (!Array.isArray(raw)) return [];
      const ids = raw
        .map((r) =>
          typeof r === "string"
            ? r
            : r && typeof r === "object"
              ? ((r as { variantId?: string; id?: string }).variantId ?? (r as { id?: string }).id)
              : null,
        )
        .filter((x): x is string => typeof x === "string" && x.length > 0 && x.length <= 64);
      return ids.filter((id) => !variantIds.includes(id)).slice(0, 6);
    },
    () => [],
  );
}
