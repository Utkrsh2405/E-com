/** Auto-converted market price preview (mirrors the markets contract's 'converted' source). Pure. */
export type MarketLike = { fxRate: number | null; priceAdjustmentBp: number; roundingMode: string };

export function applyRounding(minor: number, mode: string): number {
  if (minor <= 0) return 0;
  switch (mode) {
    case ".99": return Math.max(99, Math.ceil(minor / 100) * 100 - 1);
    case ".95": return Math.max(95, Math.ceil(minor / 100) * 100 - 5);
    case ".00": return Math.round(minor / 100) * 100;
    case "nearest10": return Math.max(0, Math.round(minor / 1000) * 1000);
    default: return Math.round(minor);
  }
}

/** Convert a base-currency minor amount into market-currency minor units; null when no usable fxRate. */
export function convertPrice(baseMinor: number, m: MarketLike): number | null {
  if (!m.fxRate || !(m.fxRate > 0) || !Number.isFinite(baseMinor)) return null;
  const raw = baseMinor * m.fxRate * (1 + m.priceAdjustmentBp / 10000);
  return applyRounding(Math.round(raw), m.roundingMode);
}

export function formatMinor(minor: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en", { style: "currency", currency }).format(minor / 100);
  } catch {
    return `${currency} ${(minor / 100).toFixed(2)}`;
  }
}
