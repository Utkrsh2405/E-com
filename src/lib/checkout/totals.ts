import { nn } from "./money";

// PURE pricing math (no DB, no I/O). Every amount is an integer in minor units of ONE currency.
// Invariant: total = goodsNet + shippingNet + codFee + (tax if prices exclude tax) - giftCard, never negative.

export type TotalsLine = { id: string; unitPaise: number; qty: number };

export type TotalsInput = {
  lines: TotalsLine[];
  /** Per-line discounts keyed by line id (e.g. variantId); clamped to the line's gross. */
  lineDiscounts?: Record<string, number>;
  /** Order-level discount, spread across lines (proportionally) for tax purposes; clamped to remaining goods. */
  orderDiscountPaise?: number;
  shippingPaise: number;
  shippingDiscountPaise?: number;
  codFeePaise?: number;
  /** Tax computed from netLineAmounts(); embedded in prices when pricesIncludeTax. */
  taxPaise?: number;
  pricesIncludeTax: boolean;
  /** Spendable gift card balance in the same currency; applied last. */
  giftCardBalancePaise?: number;
};

export type Totals = {
  subtotalPaise: number; // gross goods before any discount
  lineDiscountPaise: number;
  orderDiscountPaise: number;
  discountPaise: number; // line + order
  goodsNetPaise: number;
  shippingPaise: number; // gross shipping
  shippingDiscountPaise: number;
  shippingNetPaise: number;
  codFeePaise: number;
  taxPaise: number;
  taxIncluded: boolean;
  preGiftCardPaise: number;
  giftCardPaise: number;
  totalPaise: number; // amount payable now
};

/** Largest-remainder split of `total` proportional to `weights`. Sum === min(total, sum(weights)); never negative. */
export function allocateProportionally(total: number, weights: number[]): number[] {
  const w = weights.map(nn);
  const sum = w.reduce((a, b) => a + b, 0);
  const t = Math.min(nn(total), sum);
  if (sum === 0 || t === 0) return w.map(() => 0);
  const T = BigInt(t);
  const S = BigInt(sum);
  const parts = w.map((x, i) => {
    const num = T * BigInt(x);
    return { i, base: Number(num / S), rem: num % S };
  });
  let left = t - parts.reduce((a, p) => a + p.base, 0);
  const order = [...parts].sort((a, b) => (a.rem === b.rem ? a.i - b.i : a.rem > b.rem ? -1 : 1));
  const out = parts.map((p) => p.base);
  for (const p of order) {
    if (left <= 0) break;
    if (out[p.i] < w[p.i]) {
      out[p.i] += 1;
      left -= 1;
    }
  }
  return out;
}

/** Net (post-discount) amount of each line; this is what tax must be computed on. */
export function netLineAmounts(
  lines: TotalsLine[],
  lineDiscounts: Record<string, number> = {},
  orderDiscountPaise = 0,
): { net: number[]; lineDiscountPaise: number; orderDiscountPaise: number } {
  const afterLine = lines.map((l) => {
    const gross = nn(l.unitPaise) * nn(l.qty);
    const ld = Math.min(gross, nn(lineDiscounts[l.id] ?? 0));
    return { gross, ld, rest: gross - ld };
  });
  const alloc = allocateProportionally(orderDiscountPaise, afterLine.map((l) => l.rest));
  return {
    net: afterLine.map((l, i) => l.rest - alloc[i]),
    lineDiscountPaise: afterLine.reduce((s, l) => s + l.ld, 0),
    orderDiscountPaise: alloc.reduce((a, b) => a + b, 0),
  };
}

export function computeTotals(i: TotalsInput): Totals {
  const subtotalPaise = i.lines.reduce((s, l) => s + nn(l.unitPaise) * nn(l.qty), 0);
  const n = netLineAmounts(i.lines, i.lineDiscounts, i.orderDiscountPaise ?? 0);
  const discountPaise = n.lineDiscountPaise + n.orderDiscountPaise;
  const goodsNetPaise = subtotalPaise - discountPaise;
  const shippingPaise = nn(i.shippingPaise);
  const shippingDiscountPaise = Math.min(shippingPaise, nn(i.shippingDiscountPaise ?? 0));
  const shippingNetPaise = shippingPaise - shippingDiscountPaise;
  const codFeePaise = nn(i.codFeePaise ?? 0);
  const taxPaise = nn(i.taxPaise ?? 0);
  const taxIncluded = i.pricesIncludeTax;
  const preGiftCardPaise = goodsNetPaise + shippingNetPaise + codFeePaise + (taxIncluded ? 0 : taxPaise);
  const giftCardPaise = Math.min(nn(i.giftCardBalancePaise ?? 0), preGiftCardPaise);
  return {
    subtotalPaise,
    lineDiscountPaise: n.lineDiscountPaise,
    orderDiscountPaise: n.orderDiscountPaise,
    discountPaise,
    goodsNetPaise,
    shippingPaise,
    shippingDiscountPaise,
    shippingNetPaise,
    codFeePaise,
    taxPaise,
    taxIncluded,
    preGiftCardPaise,
    giftCardPaise,
    totalPaise: preGiftCardPaise - giftCardPaise,
  };
}

/** Progress toward the cheapest free-shipping threshold, or null when none applies / already free. */
export function freeShippingProgress(
  thresholds: number[],
  qualifyingSubtotalPaise: number,
): { thresholdPaise: number; remainingPaise: number; pct: number; reached: boolean } | null {
  const ts = thresholds.filter((t) => Number.isFinite(t) && t > 0);
  if (ts.length === 0) return null;
  const thresholdPaise = Math.min(...ts);
  const remainingPaise = Math.max(0, thresholdPaise - nn(qualifyingSubtotalPaise));
  return {
    thresholdPaise,
    remainingPaise,
    pct: Math.min(100, Math.floor((nn(qualifyingSubtotalPaise) * 100) / thresholdPaise)),
    reached: remainingPaise === 0,
  };
}

/** Converts the market fx (currency units per 1 base unit) to Order.fxRate (1 order-currency unit in base units). */
export function orderFxRate(marketFx: number | null | undefined, isPrimary: boolean): number | null {
  if (isPrimary || !marketFx || !Number.isFinite(marketFx) || marketFx <= 0) return null;
  return Math.round((1 / marketFx) * 1e8) / 1e8;
}
