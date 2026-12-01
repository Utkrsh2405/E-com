import type { PricedCheckout } from "./pricing";
import type { Totals } from "./totals";
import type { ShippingOption } from "./deps";

// Serializable view of a PricedCheckout for client components (cart drawer, cart page, checkout sidebar).
// It carries DISPLAY data only: the client can never submit these numbers back as authoritative.

export type QuoteLine = {
  variantId: string;
  sku: string;
  title: string;
  variantTitle: string | null;
  slug: string;
  image: string | null;
  unitPaise: number;
  comparePaise: number | null;
  qty: number;
  requestedQty: number;
  stock: number;
  linePaise: number;
  lineDiscountPaise: number;
  netPaise: number;
};

export type Quote = {
  currency: string;
  country: string;
  marketName: string;
  lines: QuoteLine[];
  itemCount: number;
  totals: Totals;
  applied: { code: string | null; title: string; amountPaise: number; target: string }[];
  rejected: { code: string; reason: string }[];
  shipping: {
    required: boolean;
    options: ShippingOption[];
    selectedRateId: string | null;
    free: { thresholdPaise: number; remainingPaise: number; pct: number; reached: boolean } | null;
  };
  taxBreakdown: { name: string; ratePct: number; amountPaise: number }[];
  giftCard: { code: string; appliedPaise: number; balancePaise: number } | null;
  giftCardError: string | null;
  codFeePaise: number;
  codes: string[];
  note: string;
};

export function toQuote(p: PricedCheckout, extra: { codes: string[]; note?: string }): Quote {
  return {
    currency: p.currency,
    country: p.country,
    marketName: p.market.name,
    lines: p.lines.map((l) => ({
      variantId: l.variantId,
      sku: l.sku,
      title: l.title,
      variantTitle: l.variantTitle,
      slug: l.slug,
      image: l.image,
      unitPaise: l.unitPaise,
      comparePaise: l.comparePaise,
      qty: l.qty,
      requestedQty: l.requestedQty,
      stock: l.stock,
      linePaise: l.linePaise,
      lineDiscountPaise: l.lineDiscountPaise,
      netPaise: l.netPaise,
    })),
    itemCount: p.itemCount,
    totals: p.totals,
    applied: p.discounts.applied.map((a) => ({ code: a.code, title: a.title, amountPaise: a.amountPaise, target: a.target })),
    rejected: p.discounts.rejected,
    shipping: {
      required: p.shipping.required,
      options: p.shipping.options,
      selectedRateId: p.shipping.selected?.rateId ?? null,
      free: p.shipping.free,
    },
    taxBreakdown: p.tax.breakdown,
    giftCard: p.giftCard,
    giftCardError: p.giftCardError,
    codFeePaise: p.codFeePaise,
    codes: extra.codes,
    note: extra.note ?? "",
  };
}

export const EMPTY_TOTALS: Totals = {
  subtotalPaise: 0,
  lineDiscountPaise: 0,
  orderDiscountPaise: 0,
  discountPaise: 0,
  goodsNetPaise: 0,
  shippingPaise: 0,
  shippingDiscountPaise: 0,
  shippingNetPaise: 0,
  codFeePaise: 0,
  taxPaise: 0,
  taxIncluded: true,
  preGiftCardPaise: 0,
  giftCardPaise: 0,
  totalPaise: 0,
};
