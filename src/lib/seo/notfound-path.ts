/** Pure 404 path/referrer normalizers (no I/O). */
export const MAX_NOTFOUND_PATH = 200;
const SKIP_PREFIXES = ["/admin", "/api", "/_next"];

/** Path only: no query/fragment, <= 200 chars, no control chars/backslashes, trailing slash trimmed. Null = do not record. */
export function normalizeNotFoundPath(raw: string): string | null {
  if (typeof raw !== "string") return null;
  let p = raw.split(/[?#]/)[0].trim();
  if (!p.startsWith("/") || p.startsWith("//")) return null;
  if (/[\u0000-\u001f\u007f\\\s]/.test(p)) return null;
  if (p.length > 1) p = p.replace(/\/+$/, "") || "/";
  if (p.length > MAX_NOTFOUND_PATH || p === "/") return null;
  const lower = p.toLowerCase();
  if (SKIP_PREFIXES.some((s) => lower === s || lower.startsWith(s + "/"))) return null;
  return p;
}

/** Referrer reduced to origin + pathname (https/http only, <= 300 chars). Never stores query strings. */
export function normalizeReferrer(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    const s = `${u.origin}${u.pathname}`;
    return s.length > 300 ? s.slice(0, 300) : s;
  } catch {
    return null;
  }
}

