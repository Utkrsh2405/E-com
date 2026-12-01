// Pure request-country detection helpers (no I/O): unit-testable.
import { isCountryCode } from "./countries";

export const GEO_HEADERS = ["cf-ipcountry", "x-vercel-ip-country", "cloudfront-viewer-country", "x-country"] as const;
export const MARKET_COOKIE = "market";
export const MARKET_BANNER_COOKIE = "market_banner";

/** First valid ISO2 found in the geo headers (set by the CDN / proxy), or null. "XX"/"T1" (Cloudflare unknowns) are rejected. */
export function countryFromGeoHeaders(get: (name: string) => string | null | undefined): string | null {
  for (const h of GEO_HEADERS) {
    const v = get(h)?.trim().toUpperCase();
    if (v && isCountryCode(v)) return v;
  }
  return null;
}

/** Region subtags of an Accept-Language header in preference order: "en-IN,hi;q=0.8,en-US;q=0.5" -> ["IN","US"]. */
export function regionsFromAcceptLanguage(header: string | null | undefined): string[] {
  if (!header || header.length > 500) return [];
  const items = header
    .split(",")
    .map((part, i) => {
      const [tag, ...params] = part.trim().split(";");
      const q = params.map((p) => p.trim()).find((p) => p.startsWith("q="));
      const weight = q ? Number(q.slice(2)) : 1;
      return { tag: tag.trim(), weight: Number.isFinite(weight) ? weight : 0, i };
    })
    .filter((x) => x.tag && x.weight > 0)
    .sort((a, b) => b.weight - a.weight || a.i - b.i);
  const out: string[] = [];
  for (const { tag } of items) {
    const m = /^[a-z]{2,3}(?:-[A-Za-z]{4})?-([A-Za-z]{2})$/i.exec(tag);
    const region = m?.[1].toUpperCase();
    if (region && isCountryCode(region) && !out.includes(region)) out.push(region);
  }
  return out;
}
