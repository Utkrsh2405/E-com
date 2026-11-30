export const BASE_CURRENCY = "INR";

export function minorDigits(currency: string): number {
  try {
    return new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;
  } catch {
    return 2;
  }
}

/** "199.50" -> 19950 (currency-aware). Returns null for blank/invalid/negative input. */
export function toMinor(input: string | null | undefined, currency: string): number | null {
  const t = (input ?? "").trim();
  if (!t) return null;
  if (!/^\d{1,9}(\.\d{1,4})?$/.test(t)) return null;
  const n = Math.round(parseFloat(t) * 10 ** minorDigits(currency));
  return Number.isSafeInteger(n) ? n : null;
}

export function fromMinor(minor: number | null | undefined, currency: string): string {
  if (minor == null) return "";
  const d = minorDigits(currency);
  return (minor / 10 ** d).toFixed(d);
}

export function formatMinor(minor: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en", { style: "currency", currency }).format(minor / 10 ** minorDigits(currency));
  } catch {
    return `${currency} ${fromMinor(minor, "USD")}`;
  }
}
