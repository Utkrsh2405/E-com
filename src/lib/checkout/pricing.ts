import { db } from "@/lib/db";
import { currencyDigits } from "@/lib/markets/pricing";
import type { CartLine } from "@/lib/cart/cookie";
import {
  calcTax,
  evaluateDiscountCodes,
  lookupGiftCard,
  marketForCountry,
  requestMarket,
  shippingOptions,
  variantPrices,
  type DiscountResult,
  type MarketLike,
  type ShippingOption,
  type TaxResult,
} from "./deps";
import { computeTotals, freeShippingProgress, netLineAmounts, type Totals } from "./totals";

// SERVER pricing pipeline. Nothing here trusts the client: ids come from the signed cart cookie, every price, stock
// figure, discount, shipping rate, tax and gift-card balance is recomputed from the DB on each call.
// Order of operations:
//   1 market (shipping country > request) 2 per-variant market price 3 discounts 4 shipping options + selected rate
//   5 tax on NET amounts 6 COD fee 7 gift card  ->  pure computeTotals().

export type PriceRequest = {
  lines: CartLine[];
  /** Shipping country (ISO2). When absent the request market/country (cookie/geo) is used. */
  country?: string | null;
  state?: string | null;
  postalCode?: string | null;
  codes?: string[];
  giftCode?: string | null;
  shippingRateId?: string | null;
  paymentMethod?: string | null;
  email?: string | null;
};

export type CheckoutLine = {
  variantId: string;
  productId: string;
  qty: number;
  requestedQty: number;
  /** Max purchasable (99 when untracked/backorder). */
  stock: number;
  title: string;
  variantTitle: string | null;
  sku: string;
  slug: string;
  image: string | null;
  unitPaise: number;
  comparePaise: number | null;
  linePaise: number;
  lineDiscountPaise: number;
  netPaise: number;
  weightGrams: number;
  requiresShipping: boolean;
  hsnCode: string | null;
  productType: string | null;
  collectionIds: string[];
  /** false when the stock decrement must be skipped (inventory not tracked). */
  tracked: boolean;
  allowBackorder: boolean;
};

export type PricedCheckout = {
  market: MarketLike;
  country: string;
  currency: string;
  lines: CheckoutLine[];
  itemCount: number;
  totals: Totals;
  discounts: DiscountResult;
  shipping: {
    required: boolean;
    options: ShippingOption[];
    selected: ShippingOption | null;
    /** true only when the request named a rateId that exists in the live options. */
    selectionValid: boolean;
    free: { thresholdPaise: number; remainingPaise: number; pct: number; reached: boolean } | null;
  };
  tax: TaxResult;
  giftCard: { code: string; balancePaise: number; appliedPaise: number } | null;
  giftCardError: string | null;
  codFeePaise: number;
  weightGrams: number;
};

const MAX_STOCK_UI = 99;

async function loadLines(raw: CartLine[], market: MarketLike): Promise<CheckoutLine[]> {
  if (raw.length === 0) return [];
  const variants = await db.productVariant.findMany({
    where: { id: { in: raw.map((l) => l.v) }, product: { status: "ACTIVE" } },
    select: {
      id: true,
      sku: true,
      title: true,
      pricePaise: true,
      comparePaise: true,
      stock: true,
      allowBackorder: true,
      weightGrams: true,
      imageMediaId: true,
      productId: true,
      product: {
        select: {
          title: true,
          slug: true,
          hsnCode: true,
          productType: true,
          weightGrams: true,
          requiresShipping: true,
          trackInventory: true,
          collections: { select: { collectionId: true } },
          media: { orderBy: { position: "asc" }, take: 1, select: { media: { select: { url: true } } } },
        },
      },
    },
  });
  const prices = await variantPrices(variants, market);
  const mediaIds = variants.map((v) => v.imageMediaId).filter((x): x is string => !!x);
  const media = mediaIds.length ? await db.mediaAsset.findMany({ where: { id: { in: mediaIds } }, select: { id: true, url: true } }) : [];
  const mediaUrl = new Map(media.map((m) => [m.id, m.url]));
  const byId = new Map(variants.map((v) => [v.id, v]));

  const out: CheckoutLine[] = [];
  for (const l of raw) {
    const v = byId.get(l.v);
    if (!v) continue;
    const p = prices.get(v.id);
    // never fall back to a base-currency price inside a foreign-currency order (no fx rate => resolver returns base currency)
    if (!p || String(p.currency).toUpperCase() !== market.currency.toUpperCase()) continue;
    const tracked = v.product.trackInventory;
    const unlimited = !tracked || v.allowBackorder;
    const available = unlimited ? MAX_STOCK_UI : Math.max(0, v.stock);
    const qty = Math.min(l.q, available);
    out.push({
      variantId: v.id,
      productId: v.productId,
      qty,
      requestedQty: l.q,
      stock: Math.min(available, MAX_STOCK_UI),
      title: v.product.title,
      variantTitle: v.title,
      sku: v.sku,
      slug: v.product.slug,
      image: (v.imageMediaId ? mediaUrl.get(v.imageMediaId) : null) ?? v.product.media[0]?.media.url ?? null,
      unitPaise: p.pricePaise,
      comparePaise: p.comparePaise && p.comparePaise > p.pricePaise ? p.comparePaise : null,
      linePaise: qty * p.pricePaise,
      lineDiscountPaise: 0,
      netPaise: qty * p.pricePaise,
      weightGrams: v.weightGrams ?? v.product.weightGrams ?? 0,
      requiresShipping: v.product.requiresShipping,
      hsnCode: v.product.hsnCode,
      productType: v.product.productType,
      collectionIds: v.product.collections.map((c) => c.collectionId),
      tracked,
      allowBackorder: v.allowBackorder,
    });
  }
  return out;
}

/** Free-shipping thresholds (cheapest first) of active rates that serve this destination. */
async function freeThresholds(country: string, state: string | null): Promise<number[]> {
  try {
    const rates = await db.shippingRate.findMany({
      where: { isActive: true, freeOverPaise: { not: null }, zone: { isActive: true, countries: { hasSome: [country, "*"] } } },
      select: { freeOverPaise: true, zone: { select: { states: true } } },
    });
    const st = state?.trim().toLowerCase();
    return rates
      .filter((r) => r.zone.states.length === 0 || (st && r.zone.states.some((s) => s.toLowerCase() === st)))
      .map((r) => r.freeOverPaise as number)
      .sort((a, b) => a - b);
  } catch {
    return [];
  }
}

/** Market minor units per base minor unit, for scaling discount money fields (thresholds, caps, fixed amounts). */
export function moneyScale(market: MarketLike): number {
  const base = "INR";
  if (market.isPrimary || market.currency.toUpperCase() === base) return 1;
  const fx = market.fxRate;
  if (!fx || !Number.isFinite(fx) || fx <= 0) return 1;
  return fx * 10 ** (currencyDigits(market.currency) - currencyDigits(base));
}

export async function priceCheckout(req: PriceRequest): Promise<PricedCheckout> {
  // 1. Market: the shipping country chosen at checkout wins over the browsing cookie.
  let country: string;
  let market: MarketLike;
  if (req.country) {
    country = req.country.toUpperCase();
    market = await marketForCountry(country);
  } else {
    const r = await requestMarket();
    market = r.market;
    country = r.country;
  }
  const state = req.state?.trim() || null;
  const currency = market.currency;

  // 2. Lines priced from the DB in the market currency.
  const lines = await loadLines(req.lines, market);
  const live = lines.filter((l) => l.qty > 0);
  const gross = live.reduce((s, l) => s + l.linePaise, 0);
  const itemCount = live.reduce((s, l) => s + l.qty, 0);
  const shipLines = live.filter((l) => l.requiresShipping);
  const weightGrams = shipLines.reduce((s, l) => s + l.weightGrams * l.qty, 0);
  const required = shipLines.length > 0;
  const cod = req.paymentMethod === "cod";

  // 4a. Shipping options (before discounts so the engine knows the shipping amount for free-shipping codes).
  let options: ShippingOption[] = [];
  if (required && live.length > 0) {
    options = await shippingOptions({
      country,
      state,
      postalCode: req.postalCode ?? null,
      subtotalPaise: gross,
      weightGrams,
      currency,
      cod,
    });
  }
  const named = req.shippingRateId ? options.find((o) => o.rateId === req.shippingRateId) : undefined;
  const cheapest = options.length ? [...options].sort((a, b) => a.pricePaise - b.pricePaise)[0] : null;
  const selected = named ?? cheapest;
  const selectionValid = !!named;
  const shippingGross = selected?.pricePaise ?? 0;

  // 3. Discounts (codes + automatic) evaluated by the engine against server-priced lines.
  let customerTags: string[] = [];
  let isFirstOrder = true;
  if (req.email) {
    const c = await db.customer.findUnique({ where: { email: req.email.toLowerCase() }, select: { tags: true, _count: { select: { orders: true } } } });
    if (c) {
      customerTags = c.tags;
      isFirstOrder = c._count.orders === 0;
    }
  }
  const discounts: DiscountResult =
    live.length === 0
      ? { applied: [], rejected: [], orderDiscountPaise: 0, shippingDiscountPaise: 0, lineDiscounts: {} }
      : await evaluateDiscountCodes({
          lines: live.map((l) => ({
            variantId: l.variantId,
            productId: l.productId,
            collectionIds: l.collectionIds,
            unitPaise: l.unitPaise,
            quantity: l.qty,
          })),
          subtotalPaise: gross,
          shippingPaise: shippingGross,
          customerEmail: req.email ?? null,
          customerTags,
          country,
          codes: req.codes ?? [],
          isFirstOrder,
          moneyScale: moneyScale(market),
        });

  // 5. Tax on NET amounts: line = net of discounts, shipping = net of free-shipping discount.
  const pure = live.map((l) => ({ id: l.variantId, unitPaise: l.unitPaise, qty: l.qty }));
  // The engine's lineDiscounts already carry the FULL merchandise discount (their sum === orderDiscountPaise);
  // passing orderDiscountPaise as well would discount the goods twice.
  const net = netLineAmounts(pure, discounts.lineDiscounts, 0);
  const shippingDiscount = Math.min(shippingGross, Math.max(0, Math.floor(discounts.shippingDiscountPaise)));
  const tax =
    live.length === 0
      ? { taxPaise: 0, totalExTax: 0, breakdown: [] }
      : await calcTax({
          // One unit per line carrying the net amount: avoids per-unit rounding loss on discounted lines.
          lines: live.map((l, i) => ({ unitPaise: net.net[i], quantity: 1, hsnCode: l.hsnCode, productType: l.productType })),
          shippingPaise: shippingGross - shippingDiscount,
          country,
          state,
          pricesIncludeTax: market.includesTax,
        });

  // 6. COD fee from the selected rate.
  const codFeePaise = cod && selected?.codAvailable ? selected.codFeePaise : 0;

  // 7. Gift card (balance is read-only here; the atomic redemption happens inside the order transaction).
  let giftCardInfo: { code: string; balancePaise: number } | null = null;
  let giftCardError: string | null = null;
  if (req.giftCode) {
    const g = await lookupGiftCard(req.giftCode.trim().toUpperCase(), currency);
    if (!g || !g.usable) giftCardError = "That gift card is invalid, expired, empty or in a different currency.";
    else giftCardInfo = { code: g.code, balancePaise: g.balancePaise };
  }

  const totals = computeTotals({
    lines: pure,
    lineDiscounts: discounts.lineDiscounts,
    orderDiscountPaise: 0,
    shippingPaise: shippingGross,
    shippingDiscountPaise: shippingDiscount,
    codFeePaise,
    taxPaise: tax.taxPaise,
    pricesIncludeTax: market.includesTax,
    giftCardBalancePaise: giftCardInfo?.balancePaise ?? 0,
  });

  const lineNet = new Map(live.map((l, i) => [l.variantId, net.net[i]]));
  for (const l of lines) {
    l.lineDiscountPaise = Math.min(l.linePaise, Math.max(0, Math.floor(discounts.lineDiscounts[l.variantId] ?? 0)));
    l.netPaise = lineNet.get(l.variantId) ?? 0;
  }

  const thresholds = required ? await freeThresholds(country, state) : [];
  // Free-shipping progress is measured on the discounted goods total, like the rate conditions it mirrors.
  const free = freeShippingProgress(thresholds, totals.goodsNetPaise);

  return {
    market,
    country,
    currency,
    lines,
    itemCount,
    totals,
    discounts,
    shipping: { required, options, selected, selectionValid, free },
    tax,
    giftCard: giftCardInfo ? { ...giftCardInfo, appliedPaise: totals.giftCardPaise } : null,
    giftCardError,
    codFeePaise,
    weightGrams,
  };
}
