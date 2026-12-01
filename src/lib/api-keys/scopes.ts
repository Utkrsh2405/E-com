export const API_SCOPES = ["products:read", "products:write", "orders:read", "customers:read", "inventory:write"] as const;
export type ApiScope = (typeof API_SCOPES)[number];

export const SCOPE_LABELS: Record<ApiScope, string> = {
  "products:read": "Read products and variants",
  "products:write": "Write products (reserved for future endpoints)",
  "orders:read": "Read orders (no customer PII unless customers:read is also granted)",
  "customers:read": "Read customers (email, name, phone, tags)",
  "inventory:write": "Adjust variant stock",
};

