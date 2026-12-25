/**
 * Turns a raw page path into a route pattern that is safe to store (pure; client + server).
 * Allowlist based: tokens, order ids, query strings and unknown URLs are never kept.
 */
export const OTHER_PATH = "/other";

const SLUG_RE = /^(?:[a-z0-9_-]|%[0-9a-f]{2}){1,120}$/i;
/** Public content prefixes whose slug is useful to keep (it names a public page). */
const SLUG_PREFIXES = new Set(["products", "collections", "blog", "pages"]);
const STATIC_PATHS = new Set([
  "/",
  "/cart",
  "/checkout",
  "/search",
  "/wishlist",
  "/contact",
  "/returns",
  "/collections",
  "/blog",
  "/account",
  "/account/login",
  "/account/signup",
  "/account/forgot-password",
  "/account/verify-email",
  "/account/orders",
  "/account/profile",
  "/account/security",
]);

export function normalizePagePath(raw: string): string {
  if (typeof raw !== "string" || !raw.startsWith("/")) return OTHER_PATH;
  const clean = raw.split(/[?#]/)[0].replace(/\/{2,}/g, "/").replace(/(.)\/+$/, "$1");
  if (STATIC_PATHS.has(clean)) return clean;
  const [a, b, c, ...rest] = clean.slice(1).split("/");
  if (rest.length) return OTHER_PATH;
  if (a === "checkout" && c) {
    if (b === "recover") return "/checkout/recover/[token]";
    if (b === "success" || b === "confirm") return `/checkout/${b}/[orderId]`;
  }
  if (a === "account" && b === "orders" && c) return "/account/orders/[id]";
  if (a === "unsubscribe" && b && !c) return "/unsubscribe/[token]";
  if (SLUG_PREFIXES.has(a) && b && !c) return SLUG_RE.test(b) ? `/${a}/${b}` : `/${a}/[slug]`;
  return OTHER_PATH;
}

/** True for admin pages and API calls, which are never measured. */
export const isExcludedPath = (path: string): boolean => /^\/(admin|admin-login|api|setup)(?:[/?#]|$)/.test(path);
