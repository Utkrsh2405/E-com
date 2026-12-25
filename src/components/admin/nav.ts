import type { PermissionKey } from "@/lib/rbac";
import type { IconName } from "./icons";

export type NavItem = { href: string; label: string; icon: IconName; permission?: PermissionKey; description?: string };
export type NavGroup = { label: string; icon: IconName; items: NavItem[] };

export const NAV_GROUPS: NavGroup[] = [
  {
    label: "Overview",
    icon: "chart",
    items: [
      { href: "/admin/dashboard", label: "Dashboard", icon: "dashboard", description: "Store performance at a glance" },
      { href: "/admin/speed", label: "Store speed", icon: "chart", permission: "reports:read", description: "Page speed, API delays and SEO health" },
      { href: "/admin/reports", label: "Reports", icon: "chart", permission: "reports:read", description: "Sales and traffic reports" },
      { href: "/admin/reports/ai", label: "AI Reports", icon: "sparkle", permission: "reports:read", description: "AI-generated insights" },
    ],
  },
  {
    label: "Orders",
    icon: "cart",
    items: [
      { href: "/admin/orders", label: "Orders", icon: "cart", permission: "orders:read", description: "Fulfil and track customer orders" },
      { href: "/admin/draft-orders", label: "Draft orders", icon: "pen", permission: "draft-orders:write", description: "Create orders on behalf of customers" },
      { href: "/admin/returns", label: "Returns", icon: "redirect", permission: "returns:manage", description: "Return and refund requests" },
      { href: "/admin/abandoned", label: "Abandoned checkouts", icon: "mail", permission: "abandoned:manage", description: "Recover lost sales" },
    ],
  },
  {
    label: "Products",
    icon: "box",
    items: [
      { href: "/admin/products", label: "Products", icon: "box", permission: "products:read", description: "Manage your catalog and inventory" },
      { href: "/admin/collections", label: "Collections", icon: "layers", permission: "collections:write", description: "Group products into collections" },
      { href: "/admin/inventory", label: "Inventory", icon: "store", permission: "inventory:write", description: "Stock levels and history" },
      { href: "/admin/media", label: "Media", icon: "image", permission: "media:write", description: "Upload and organise images" },
      { href: "/admin/import", label: "Import / Export", icon: "arrow", permission: "import:run", description: "Bulk import and export products" },
    ],
  },
  {
    label: "Customers",
    icon: "users",
    items: [
      { href: "/admin/customers", label: "Customers", icon: "users", permission: "customers:read", description: "Customer profiles and segments" },
      { href: "/admin/reviews", label: "Reviews", icon: "pen", permission: "reviews:moderate", description: "Moderate product reviews" },
    ],
  },
  {
    label: "Marketing",
    icon: "megaphone",
    items: [
      { href: "/admin/marketing", label: "Marketing", icon: "megaphone", permission: "settings:manage", description: "Popups, subscribers and cross-sell" },
      { href: "/admin/discounts", label: "Discounts", icon: "sparkle", permission: "discounts:manage", description: "Codes and automatic discounts" },
      { href: "/admin/gift-cards", label: "Gift cards", icon: "card", permission: "gift-cards:manage", description: "Issue and track gift cards" },
    ],
  },
  {
    label: "Online store",
    icon: "store",
    items: [
      { href: "/admin/design/templates", label: "Templates", icon: "store", permission: "pages:write", description: "Twenty ready-made shop designs" },
      { href: "/admin/design", label: "Design", icon: "palette", permission: "pages:write", description: "Theme and appearance" },
      { href: "/admin/design/header-footer", label: "Header and footer", icon: "layers", permission: "settings:manage", description: "Design the header and footer" },
      { href: "/admin/design/announcement", label: "Announcement bar", icon: "megaphone", permission: "settings:manage", description: "A short message at the top of every page" },
      { href: "/admin/navigation", label: "Navigation", icon: "menu", permission: "pages:write", description: "Menus and footer links" },
      { href: "/admin/pages", label: "Pages", icon: "file", permission: "pages:write", description: "Edit storefront pages" },
      { href: "/admin/blog", label: "Blog", icon: "pen", permission: "pages:write", description: "Publish articles and news" },
    ],
  },
  {
    label: "SEO",
    icon: "search",
    items: [
      { href: "/admin/seo", label: "SEO", icon: "search", permission: "seo:write", description: "Search metadata and defaults" },
      { href: "/admin/redirects", label: "Redirects", icon: "redirect", permission: "seo:write", description: "Manage URL redirects" },
      { href: "/admin/seo/404", label: "404 monitor", icon: "search", permission: "seo:write", description: "Broken links visitors hit" },
      { href: "/admin/settings/sitemap", label: "Sitemap", icon: "file", permission: "seo:write", description: "Sitemap configuration" },
      { href: "/admin/settings/llms", label: "llms.txt", icon: "cpu", permission: "seo:write", description: "Guidance for AI crawlers" },
      { href: "/admin/settings/search-console", label: "Search Console", icon: "search", permission: "integrations:manage", description: "Verify your site with Google Search Console" },
    ],
  },
  {
    label: "Store settings",
    icon: "settings",
    items: [
      { href: "/admin/settings/store", label: "Store", icon: "store", permission: "settings:manage", description: "Store profile and checkout" },
      { href: "/admin/settings/markets", label: "Markets", icon: "home", permission: "markets:manage", description: "Countries, currencies and prices" },
      { href: "/admin/settings/shipping", label: "Shipping", icon: "truck", permission: "shipping:manage", description: "Zones and rates" },
      { href: "/admin/settings/taxes", label: "Taxes", icon: "card", permission: "taxes:manage", description: "GST and tax rules" },
      { href: "/admin/settings/payments", label: "Payments", icon: "card", permission: "integrations:manage", description: "Payment providers" },
      { href: "/admin/settings/couriers", label: "Couriers", icon: "truck", permission: "integrations:manage", description: "Shipping carriers" },
      { href: "/admin/settings/notifications", label: "Notifications", icon: "mail", permission: "settings:manage", description: "Notification email templates" },
      { href: "/admin/settings/ids", label: "IDs generator", icon: "code", permission: "settings:manage", description: "SKU and product ID rules" },
    ],
  },
  {
    label: "Integrations",
    icon: "plug",
    items: [
      { href: "/admin/settings", label: "Integrations", icon: "settings", permission: "integrations:manage", description: "All integrations in one place" },
      { href: "/admin/settings/email", label: "Email", icon: "mail", permission: "integrations:manage", description: "Email provider for codes and notifications" },
      { href: "/admin/settings/auth", label: "Sign-in", icon: "key", permission: "integrations:manage", description: "Google, Facebook, email code and password login" },
      { href: "/admin/settings/analytics", label: "Analytics", icon: "chart", permission: "integrations:manage", description: "Google Analytics, Meta Pixel and Microsoft Clarity" },
      { href: "/admin/settings/ads", label: "Ads", icon: "megaphone", permission: "integrations:manage", description: "Ad and tracking pixels" },
      { href: "/admin/settings/storage", label: "Storage", icon: "image", permission: "integrations:manage", description: "Connect an image bucket (S3, R2, Blob)" },
      { href: "/admin/settings/ai", label: "AI", icon: "cpu", permission: "integrations:manage", description: "AI provider settings" },
      { href: "/admin/settings/api-keys", label: "API keys", icon: "key", permission: "api-keys:manage", description: "Keys for the public API" },
      { href: "/admin/webhooks", label: "Webhooks", icon: "webhook", permission: "integrations:manage", description: "Event notifications" },
      { href: "/admin/plugins", label: "Plugins", icon: "plug", permission: "plugins:manage", description: "Extend your store" },
    ],
  },
  {
    label: "Team & system",
    icon: "shield",
    items: [
      { href: "/admin/users", label: "Users", icon: "users", permission: "users:manage", description: "Invite and manage staff and customers" },
      { href: "/admin/roles", label: "Roles", icon: "shield", permission: "users:manage", description: "Custom roles and permissions" },
      { href: "/admin/profile", label: "My profile", icon: "user", description: "Your name, photo and password" },
      { href: "/admin/activity", label: "Activity log", icon: "shield", permission: "audit:read", description: "Who changed what and when" },
      { href: "/admin/tools/cache", label: "Cache", icon: "cpu", permission: "cache:clear", description: "Clear storefront caches" },
      { href: "/admin/files", label: "Code editor", icon: "code", permission: "files:edit", description: "Edit theme and component source files" },
    ],
  },
];

/** Groups/items the given permission set may see (empty groups removed). */
export function visibleNav(permissions: readonly string[]): NavGroup[] {
  return NAV_GROUPS.map((g) => ({
    ...g,
    items: g.items.filter((i) => !i.permission || permissions.includes(i.permission)),
  })).filter((g) => g.items.length > 0);
}
