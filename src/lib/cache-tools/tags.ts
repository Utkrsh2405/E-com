import { isSafeRelativePath } from "@/lib/seo/schema";

/** Known revalidation tags (grepped from cacheTag()/settingTag() usage) and the one-click groups. Pure module. */
export const SETTING_KEYS = [
  "store-profile",
  "header-config",
  "footer-config",
  "llms-txt",
  "sitemap-config",
  "id-rules",
  "email-templates",
  "checkout-config",
] as const;

export type CacheGroup = { id: string; label: string; description: string; tags: string[] };

export const CACHE_GROUPS: CacheGroup[] = [
  { id: "products", label: "Products", description: "Product pages, listings and product feeds.", tags: ["products"] },
  { id: "collections", label: "Collections", description: "Collection pages and their product lists.", tags: ["collections"] },
  { id: "pages", label: "Pages and blog", description: "Custom pages, home page layout and blog posts.", tags: ["pages", "blog"] },
  { id: "navigation", label: "Navigation, header and footer", description: "Menus and the designed header/footer.", tags: ["navigation", "setting:header-config", "setting:footer-config"] },
  {
    id: "settings",
    label: "Settings",
    description: "Store profile, theme, markets, auth and ads configuration.",
    tags: ["design", "theme", "markets", "auth-settings", "ads-config", ...SETTING_KEYS.map((k) => `setting:${k}`)],
  },
  { id: "seo", label: "Sitemap and SEO", description: "Sitemap, robots, llms.txt, SEO defaults and redirects.", tags: ["seo", "sitemap", "redirects", "setting:sitemap-config", "setting:llms-txt"] },
  {
    id: "storefront",
    label: "Storefront (all content)",
    description: "Products, collections, pages, blog, navigation and SEO in one go.",
    tags: ["products", "collections", "pages", "blog", "navigation", "seo", "sitemap", "redirects", "design", "theme", "markets"],
  },
];

export const KNOWN_TAGS: string[] = [...new Set(CACHE_GROUPS.flatMap((g) => g.tags))].sort();
export const ALL_TAGS: string[] = KNOWN_TAGS;

const DYNAMIC_TAG = /^(product|collection|page|blog|setting):[A-Za-z0-9:_.-]{1,100}$/;

/** Known tag or a per-entity tag like product:my-slug. */
export function isValidTag(tag: string): boolean {
  return KNOWN_TAGS.includes(tag) || DYNAMIC_TAG.test(tag);
}

/** Relative path only: single leading slash, no query/fragment/backslash/whitespace/control chars, <= 200 chars. */
export function validatePurgePath(raw: string): { ok: true; path: string } | { ok: false; error: string } {
  const p = raw.trim();
  if (!p) return { ok: false, error: "Enter a path like /products/my-product" };
  if (p.length > 200) return { ok: false, error: "Path is too long (max 200 characters)" };
  if (/[?#]/.test(p)) return { ok: false, error: "Do not include a query string or #fragment" };
  if (!isSafeRelativePath(p)) return { ok: false, error: 'Path must start with a single "/" and contain no spaces or backslashes' };
  if (p === "/admin" || p.startsWith("/admin/") || p === "/api" || p.startsWith("/api/")) return { ok: false, error: "Admin and API paths cannot be purged here" };
  return { ok: true, path: p.length > 1 ? p.replace(/\/+$/, "") : p };
}

export function groupById(id: string): CacheGroup | undefined {
  return CACHE_GROUPS.find((g) => g.id === id);
}
