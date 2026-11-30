// Pure cell parsers for the product importer.

const ZERO_DECIMAL = new Set(["JPY", "KRW", "VND", "CLP", "ISK", "UGX", "XOF", "XAF", "PYG", "RWF"]);
const MAX_MINOR = 2_000_000_000; // Postgres Int ceiling is 2_147_483_647

/**
 * Parses a money cell to integer minor units. Accepts "1,299.50", "Rs. 499", "$12", "12.5".
 * Returns null for blank, undefined for invalid (so callers can tell the two apart).
 */
export function parseMoney(raw: string | undefined, currency = "INR"): number | null | undefined {
  if (raw == null) return null;
  const s = raw.trim();
  if (s === "") return null;
  const cleaned = s.replace(/^(rs\.?|inr|usd|eur|gbp|aed|[$₹€£])\s*/i, "").replace(/[,\s_]/g, "");
  if (!/^\d{1,10}(\.\d{1,4})?$/.test(cleaned)) return undefined;
  const zero = ZERO_DECIMAL.has(currency.toUpperCase());
  const n = zero ? Math.round(Number(cleaned)) : Math.round(Number(cleaned) * 100);
  return n > MAX_MINOR ? undefined : n;
}

/** Non-negative/negative integer cell. null = blank, undefined = invalid. */
export function parseInteger(raw: string | undefined): number | null | undefined {
  if (raw == null) return null;
  const s = raw.trim().replace(/,/g, "");
  if (s === "") return null;
  if (!/^[-+]?\d{1,9}$/.test(s)) return undefined;
  return Number(s);
}

export function parseBool(raw: string | undefined): boolean | null {
  const s = (raw ?? "").trim().toLowerCase();
  if (["true", "yes", "y", "1", "published", "active"].includes(s)) return true;
  if (["false", "no", "n", "0", "unpublished", "draft"].includes(s)) return false;
  return null;
}

export type ParsedStatus = "ACTIVE" | "DRAFT" | "ARCHIVED";
export function parseStatus(raw: string | undefined): ParsedStatus | null | undefined {
  const s = (raw ?? "").trim().toLowerCase();
  if (s === "") return null;
  if (["active", "published", "live"].includes(s)) return "ACTIVE";
  if (["draft", "unpublished", "hidden"].includes(s)) return "DRAFT";
  if (["archived", "archive"].includes(s)) return "ARCHIVED";
  return undefined;
}

/** Comma-separated tags: trimmed, de-duplicated case-insensitively (first spelling kept), max 50, 60 chars each. */
export function normalizeTags(raw: string | undefined): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of (raw ?? "").split(",")) {
    const t = part.trim().replace(/\s+/g, " ").slice(0, 60);
    const k = t.toLowerCase();
    if (!t || seen.has(k)) continue;
    seen.add(k);
    out.push(t);
    if (out.length >= 50) break;
  }
  return out;
}

export function splitList(raw: string | undefined): string[] {
  return normalizeTags((raw ?? "").replace(/[|;]/g, ","));
}

/** The storefront shows descriptions as text, so HTML in "Body (HTML)" is flattened to plain text. */
export function htmlToText(raw: string | undefined): string {
  return (raw ?? "")
    .replace(/<\s*(br|\/p|\/div|\/li|\/h[1-6])\s*\/?>/gi, "\n")
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, "")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, 20_000);
}

export function slugifyHandle(input: string): string {
  return (
    input
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80)
  );
}
