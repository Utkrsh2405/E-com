// Pure pricing maths for markets (no I/O, no Node-only imports): safe for server AND client bundles
// (the admin form uses it for live previews). All money is integer minor units.

export const ROUNDING_MODES = ["none", ".99", ".00", ".95", "nearest10"] as const;
export type RoundingMode = (typeof ROUNDING_MODES)[number];

export const MAX_MINOR = 2_147_483_647; // Prisma Int upper bound

export type MarketPricingInput = {
  currency: string;
  fxRate: number | null;
  priceAdjustmentBp: number;
  roundingMode: string;
  isPrimary?: boolean;
};

export type ResolvedPrice = {
  pricePaise: number;
  comparePaise: number | null;
  currency: string;
  source: "explicit" | "converted" | "base";
};

export function isRoundingMode(v: unknown): v is RoundingMode {
  return typeof v === "string" && (ROUNDING_MODES as readonly string[]).includes(v);
}

const digitsCache = new Map<string, number>();

/** Minor-unit digits of an ISO 4217 currency (JPY/KRW -> 0, KWD -> 3, INR/USD -> 2). Unknown codes -> 2. */
export function currencyDigits(currency: string): number {
  const code = currency.toUpperCase();
  const hit = digitsCache.get(code);
  if (hit !== undefined) return hit;
  let d = 2;
  try {
    d = new Intl.NumberFormat("en", { style: "currency", currency: code }).resolvedOptions().maximumFractionDigits ?? 2;
  } catch {
    d = 2;
  }
  digitsCache.set(code, d);
  return d;
}

const clamp = (n: number) => Math.min(MAX_MINOR, Math.max(0, n));

/**
 * Charm / step rounding on a minor-unit amount. `digits` is the currency's minor digits.
 * - ".99": keep the whole units, end in .99 (12.30 -> 12.99). For zero-digit currencies behaves like ".00".
 * - ".95": likewise with .95 (needs >= 2 digits; 1-digit currencies use .9; 0-digit use ".00").
 * - ".00": round to the nearest whole unit (never below 1 unit).
 * - "nearest10": round to the nearest 10 whole units (never below 10).
 */
export function applyRounding(minor: number, mode: string, digits: number): number {
  const m = Math.max(0, Math.round(minor));
  const unit = 10 ** digits;
  switch (mode) {
    case ".00":
      return clamp(Math.max(unit, Math.round(m / unit) * unit));
    case ".99": {
      if (digits === 0) return clamp(Math.max(unit, m));
      return clamp(Math.floor(m / unit) * unit + (unit - 1));
    }
    case ".95": {
      if (digits === 0) return clamp(Math.max(unit, m));
      const frac = digits >= 2 ? 95 * 10 ** (digits - 2) : unit - 1;
      return clamp(Math.floor(m / unit) * unit + frac);
    }
    case "nearest10": {
      const step = 10 * unit;
      return clamp(Math.max(step, Math.round(m / step) * step));
    }
    default:
      return clamp(m);
  }
}

/** base minor units -> target minor units: base x fx x (1 + bp/10000), adjusting for differing minor digits. No rounding mode. */
export function convertMinor(baseMinor: number, o: { baseDigits: number; targetDigits: number; fx: number; bp: number }): number {
  const major = baseMinor / 10 ** o.baseDigits;
  return Math.round(major * o.fx * (1 + o.bp / 10000) * 10 ** o.targetDigits);
}

/**
 * Resolve a variant's price for a market.
 *  1. explicit VariantMarketPrice wins (already in market currency).
 *  2. primary market (or same currency with no fx) -> base price unchanged ('base').
 *  3. otherwise base x fxRate x (1 + adj) then rounding mode ('converted').
 *  4. no usable fxRate for a foreign currency -> the base price in the BASE currency ('base'); we never
 *     label a base-currency number with a foreign currency code.
 */
export function resolveVariantPrice(
  variant: { pricePaise: number; comparePaise: number | null; id?: string },
  market: MarketPricingInput,
  explicit?: { pricePaise: number; comparePaise: number | null } | null,
  baseCurrency = "INR",
): ResolvedPrice {
  const currency = market.currency.toUpperCase();
  const base = baseCurrency.toUpperCase();
  if (explicit && explicit.pricePaise > 0) {
    const cmp = explicit.comparePaise && explicit.comparePaise > explicit.pricePaise ? explicit.comparePaise : null;
    return { pricePaise: explicit.pricePaise, comparePaise: cmp, currency, source: "explicit" };
  }
  const sameCurrency = currency === base;
  if (market.isPrimary || (sameCurrency && (!market.fxRate || market.fxRate === 1) && market.priceAdjustmentBp === 0)) {
    return { pricePaise: variant.pricePaise, comparePaise: variant.comparePaise, currency: base, source: "base" };
  }
  const fx = sameCurrency ? 1 : market.fxRate;
  if (!fx || !Number.isFinite(fx) || fx <= 0) {
    return { pricePaise: variant.pricePaise, comparePaise: variant.comparePaise, currency: base, source: "base" };
  }
  const opts = { baseDigits: currencyDigits(base), targetDigits: currencyDigits(currency), fx, bp: market.priceAdjustmentBp };
  const digits = opts.targetDigits;
  const price = applyRounding(convertMinor(variant.pricePaise, opts), market.roundingMode, digits);
  let compare: number | null = null;
  if (variant.comparePaise && variant.comparePaise > variant.pricePaise) {
    const c = applyRounding(convertMinor(variant.comparePaise, opts), market.roundingMode, digits);
    compare = c > price ? c : null;
  }
  return { pricePaise: price, comparePaise: compare, currency, source: "converted" };
}

const LOCALE_BY_CURRENCY: Record<string, string> = { INR: "en-IN", GBP: "en-GB", EUR: "en-IE", JPY: "ja-JP", AUD: "en-AU", CAD: "en-CA" };
const fmtCache = new Map<string, Intl.NumberFormat>();

/** Format minor units with Intl.NumberFormat. Invalid currency codes degrade to "CODE 12.34". */
export function formatMoney(minor: number, currency: string, locale?: string): string {
  const code = currency.toUpperCase();
  const digits = currencyDigits(code);
  const amount = minor / 10 ** digits;
  const loc = locale ?? LOCALE_BY_CURRENCY[code] ?? "en-US";
  const key = `${loc}|${code}`;
  try {
    let f = fmtCache.get(key);
    if (!f) {
      f = new Intl.NumberFormat(loc, { style: "currency", currency: code });
      fmtCache.set(key, f);
    }
    return f.format(amount);
  } catch {
    return `${code} ${amount.toFixed(digits)}`;
  }
}

/** "1,234.50" / "1234.5" -> minor units, or null when invalid (negative, too many decimals, overflow). */
export function parseMajor(input: string, currency: string): number | null {
  const s = input.trim().replace(/,/g, "");
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const digits = currencyDigits(currency);
  const [whole, frac = ""] = s.split(".");
  if (frac.length > digits) return null;
  const minor = Number(whole) * 10 ** digits + Number(frac.padEnd(digits, "0") || 0);
  if (!Number.isSafeInteger(minor) || minor > MAX_MINOR) return null;
  return minor;
}

export function minorToMajorString(minor: number, currency: string): string {
  const d = currencyDigits(currency);
  return (minor / 10 ** d).toFixed(d);
}

/** Example for the admin rounding picker: how `sampleBaseMinor` would round for the given mode. */
export function roundingExample(mode: string, currency: string, sampleMajor = 1234.37): string {
  const d = currencyDigits(currency);
  return formatMoney(applyRounding(Math.round(sampleMajor * 10 ** d), mode, d), currency);
}
