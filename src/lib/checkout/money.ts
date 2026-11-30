// Client-safe money helpers. All amounts are integer minor units (paise/cents), 2 decimals for every currency.
// Zero-decimal currencies (JPY, KRW, ...) are intentionally unsupported for ONLINE payments (see payment-support.ts)
// because providers expect different minor-unit scales for them.

const cache = new Map<string, Intl.NumberFormat>();

export function formatMoney(minor: number, currency: string, locale?: string): string {
  const key = `${currency}|${locale ?? ""}`;
  let f = cache.get(key);
  if (!f) {
    try {
      f = new Intl.NumberFormat(locale ?? (currency === "INR" ? "en-IN" : undefined), { style: "currency", currency });
    } catch {
      f = new Intl.NumberFormat(undefined, { style: "currency", currency: "USD" });
    }
    cache.set(key, f);
  }
  return f.format(minor / 100);
}

/** Clamp to a non-negative safe integer. */
export const nn = (n: number): number => (Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);
