/** Pure helpers for the advanced blocks (client + server safe, unit tested). */

/** Only https Google Maps / OpenStreetMap embed URLs are accepted for the map iframe. Returns the normalized URL or null. */
export function parseMapEmbed(raw: string): string | null {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || u.username || u.password) return null;
  const host = u.hostname.toLowerCase();
  if ((host === "www.google.com" || host === "google.com") && u.pathname.startsWith("/maps/embed")) return u.toString();
  if (host === "www.openstreetmap.org" && u.pathname === "/export/embed.html") return u.toString();
  if (host === "maps.google.com" && u.pathname === "/maps" && u.searchParams.get("output") === "embed") return u.toString();
  return null;
}

/** "YYYY-MM-DD" or "YYYY-MM-DDTHH:mm[:ss]" (local or with Z/offset) -> valid when Date.parse accepts it. */
export function isValidTarget(v: string): boolean {
  if (v === "") return true;
  if (!/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:\d{2})?)?$/.test(v)) return false;
  if (!Number.isFinite(Date.parse(v))) return false;
  const [y, m, d] = v.slice(0, 10).split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/** Coupon codes: letters, digits, dash and underscore only. */
export const COUPON_RE = /^[A-Za-z0-9_-]{0,32}$/;
/** HTML form field name for the newsletter email input. */
export const FIELD_NAME_RE = /^[A-Za-z][A-Za-z0-9_-]{0,31}$/;

/** Split a textarea into trimmed, non-empty lines (max `limit`). */
export function lines(v: string, limit = 12): string[] {
  return v
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, limit);
}

/** Comparison table cell display: yes/no tokens become marks. */
export function cellKind(v: string): "yes" | "no" | "text" {
  const s = v.trim().toLowerCase();
  if (["yes", "y", "true", "✓", "✔", "check"].includes(s)) return "yes";
  if (["no", "n", "false", "-", "✗", "✘", "x", "none"].includes(s)) return "no";
  return "text";
}
