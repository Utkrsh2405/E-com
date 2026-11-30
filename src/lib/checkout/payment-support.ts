// Which online payment providers can charge which currency. Pure; used to hide unsupported methods per market.
//
//  - stripe:   accepts essentially all 2-decimal currencies, so any non-zero-decimal currency is allowed.
//  - razorpay: INR plus a conservative allowlist of international currencies. International cards must also be
//              enabled on the merchant account; if not, createPayment fails and the order is cleanly cancelled.
//  - cashfree: INR only (international payments need a separate product), so it is hidden for other markets.
//  - cod:      no provider call; availability is decided by the chosen shipping rate (codAvailable) and the COD cap.
//  - Zero-decimal currencies (JPY, KRW, VND, ...) are NOT supported for online payments: our "minor units" are
//    always x100 but providers expect different scales for these, which would mis-charge by 100x. COD stays allowed.

export const ZERO_DECIMAL_CURRENCIES = new Set([
  "BIF", "CLP", "DJF", "GNF", "JPY", "KMF", "KRW", "MGA", "PYG", "RWF", "UGX", "VND", "VUV", "XAF", "XOF", "XPF",
]);

const RAZORPAY_CURRENCIES = new Set(["INR", "USD", "EUR", "GBP", "AED", "SGD", "AUD", "CAD", "HKD", "CHF", "SAR", "QAR", "MYR"]);

export function providerSupportsCurrency(provider: string, currency: string): boolean {
  const c = currency.toUpperCase();
  if (provider === "cod") return true;
  if (ZERO_DECIMAL_CURRENCIES.has(c)) return false;
  switch (provider) {
    case "stripe":
      return true;
    case "razorpay":
      return RAZORPAY_CURRENCIES.has(c);
    case "cashfree":
      return c === "INR";
    default:
      return false;
  }
}

export type MethodOption = { id: string; label: string };

/** Filters enabled methods for a currency and (for COD) the selected rate's COD flag + cap. */
export function availableMethods(
  enabled: MethodOption[],
  opts: { currency: string; codAvailable: boolean; codWithinCap: boolean; shippingRequired: boolean },
): MethodOption[] {
  return enabled.filter((m) => {
    if (m.id === "cod") return opts.shippingRequired && opts.codAvailable && opts.codWithinCap;
    return providerSupportsCurrency(m.id, opts.currency);
  });
}

/** COD cap is configured in BASE-currency minor units (env COD_MAX_PAISE, default INR 50,000); convert for the market. */
export function codCapInMarket(baseCapPaise: number, marketFx: number | null | undefined, isPrimary: boolean): number {
  if (isPrimary || !marketFx || !Number.isFinite(marketFx) || marketFx <= 0) return baseCapPaise;
  return Math.floor(baseCapPaise * marketFx);
}
