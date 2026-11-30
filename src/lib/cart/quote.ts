import { readCartLines } from "./cart";
import { readCartMeta } from "./meta";
import { priceCheckout } from "@/lib/checkout/pricing";
import { toQuote, EMPTY_TOTALS, type Quote } from "@/lib/checkout/quote";

/** Priced, serializable view of the current cart (codes + shipping estimate from the signed cart_meta cookie). */
export async function buildCartQuote(): Promise<Quote> {
  const [lines, meta] = await Promise.all([readCartLines(), readCartMeta()]);
  if (lines.length === 0) {
    return {
      currency: "INR",
      country: meta.country ?? "IN",
      marketName: "",
      lines: [],
      itemCount: 0,
      totals: EMPTY_TOTALS,
      applied: [],
      rejected: [],
      shipping: { required: false, options: [], selectedRateId: null, free: null },
      taxBreakdown: [],
      giftCard: null,
      giftCardError: null,
      codFeePaise: 0,
      codes: meta.codes,
      note: meta.note ?? "",
    };
  }
  const priced = await priceCheckout({
    lines,
    country: meta.country ?? null,
    state: meta.state ?? null,
    postalCode: meta.pin ?? null,
    codes: meta.codes,
  });
  return toQuote(priced, { codes: meta.codes, note: meta.note });
}
