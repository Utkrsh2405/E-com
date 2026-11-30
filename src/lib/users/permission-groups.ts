// Pure, client-safe: groups RBAC permission keys by admin area for the role matrix.
import { PERMISSIONS } from "@/lib/rbac";

export const PERMISSION_GROUPS: { id: string; label: string; keys: readonly string[] }[] = [
  { id: "catalog", label: "Catalog", keys: ["products:read", "products:write", "collections:write", "media:write", "inventory:write", "import:run"] },
  { id: "orders", label: "Orders", keys: ["orders:read", "orders:write", "orders:refund", "draft-orders:write", "returns:manage", "customers:read", "customers:write", "reviews:moderate"] },
  { id: "content", label: "Content", keys: ["pages:write", "seo:write"] },
  { id: "marketing", label: "Marketing", keys: ["discounts:manage", "gift-cards:manage", "abandoned:manage", "reports:read", "reports:export"] },
  { id: "settings", label: "Settings", keys: ["shipping:manage", "taxes:manage", "markets:manage", "settings:manage", "cache:clear", "audit:read", "integrations:manage", "plugins:manage", "users:manage"] },
  { id: "developer", label: "Developer", keys: ["pages:code", "files:edit", "api-keys:manage"] },
];

export const PERMISSION_LABELS: Record<string, string> = {
  "products:read": "View products",
  "products:write": "Create and edit products",
  "collections:write": "Manage collections",
  "media:write": "Upload and manage media",
  "orders:read": "View orders",
  "orders:write": "Update orders",
  "orders:refund": "Refund orders",
  "customers:read": "View customer details",
  "pages:write": "Edit pages and blog",
  "seo:write": "Edit SEO",
  "reports:read": "View reports",
  "reports:export": "Export reports",
  "integrations:manage": "Manage integrations (sensitive)",
  "plugins:manage": "Manage plugins",
  "users:manage": "Manage users and roles (sensitive)",
  "pages:code": "Add raw HTML/CSS/JS blocks (sensitive)",
  "files:edit": "Edit storefront source files (sensitive)",
  "inventory:write": "Adjust inventory",
  "import:run": "Bulk import and export",
  "draft-orders:write": "Create draft orders",
  "returns:manage": "Manage returns",
  "customers:write": "Edit customers",
  "reviews:moderate": "Moderate reviews",
  "discounts:manage": "Manage discounts",
  "gift-cards:manage": "Manage gift cards",
  "abandoned:manage": "Manage abandoned carts",
  "settings:manage": "Manage store settings",
  "shipping:manage": "Manage shipping",
  "taxes:manage": "Manage taxes",
  "markets:manage": "Manage markets",
  "cache:clear": "Clear caches",
  "audit:read": "View audit log",
  "api-keys:manage": "Manage API keys (sensitive)",
};

/** Group arbitrary permission keys; unknown keys land in "Other" so nothing is silently dropped. */
export function groupPermissions(keys: Iterable<string>) {
  const have = new Set(keys);
  const known = new Set<string>();
  const out = PERMISSION_GROUPS.map((g) => {
    g.keys.forEach((k) => known.add(k));
    return { ...g, keys: g.keys.filter((k) => have.has(k)) };
  }).filter((g) => g.keys.length > 0);
  const other = [...have].filter((k) => !known.has(k)).sort();
  if (other.length) out.push({ id: "other", label: "Other", keys: other });
  return out;
}

export const ALL_PERMISSION_KEYS: readonly string[] = PERMISSIONS;
