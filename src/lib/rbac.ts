// Single source of truth for roles and permissions. Seeded into the DB; enforced via requirePermission().
export const PERMISSIONS = [
  "products:read", "products:write",
  "collections:write",
  "media:write",
  "inventory:write",
  "import:run", // bulk import/export of products, customers, orders
  "orders:read", "orders:write", "orders:refund",
  "draft-orders:write",
  "returns:manage",
  "customers:read", "customers:write",
  "reviews:moderate",
  "discounts:manage", // coupons, automatic discounts, bulk code generator
  "gift-cards:manage",
  "shipping:manage", // shipping zones and rates
  "taxes:manage",
  "markets:manage", // countries, currencies, price lists
  "abandoned:manage",
  "pages:write",
  "pages:code", // add/edit raw HTML/CSS/JS blocks; SUPER_ADMIN only by default (via "*")
  "files:edit", // edit storefront source files from the admin (theme code editor); SUPER_ADMIN only by default
  "seo:write",
  "settings:manage", // store profile, notifications, header/footer, llms.txt, sitemap
  "cache:clear",
  "integrations:manage",
  "api-keys:manage", // REST API keys; SUPER_ADMIN only by default
  "audit:read",
  "reports:read", "reports:export",
  "plugins:manage",
  "users:manage",
] as const;

export type PermissionKey = (typeof PERMISSIONS)[number];

export const ROLE_PERMISSIONS: Record<string, readonly PermissionKey[] | "*"> = {
  SUPER_ADMIN: "*",
  STORE_MANAGER: [
    "products:read", "products:write", "collections:write", "media:write", "inventory:write", "import:run",
    "orders:read", "orders:write", "orders:refund", "draft-orders:write", "returns:manage",
    "customers:read", "customers:write", "reviews:moderate",
    "discounts:manage", "gift-cards:manage", "shipping:manage", "taxes:manage", "markets:manage", "abandoned:manage",
    "pages:write", "seo:write", "settings:manage", "cache:clear", "audit:read",
    "reports:read", "reports:export",
  ],
  MERCHANDISER: [
    "products:read", "products:write", "collections:write", "media:write", "inventory:write",
    "reviews:moderate", "pages:write", "seo:write", "cache:clear",
  ],
  ANALYST: ["products:read", "orders:read", "customers:read", "reports:read", "reports:export"],
  SUPPORT: ["orders:read", "orders:write", "draft-orders:write", "returns:manage", "customers:read", "customers:write", "reviews:moderate"],
  CUSTOMER: [],
};

export function expandPermissions(role: string): PermissionKey[] {
  const p = ROLE_PERMISSIONS[role];
  return p === "*" ? [...PERMISSIONS] : [...(p ?? [])];
}
