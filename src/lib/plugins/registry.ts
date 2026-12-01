// Registry of internal modules that can be toggled. Pure data (safe to import anywhere).
// Only modules with implemented:true map to real functionality today; the rest are placeholders whose flag
// is stored but has no effect until the feature is built.

export const PLUGIN_IDS = ["loyalty-points", "abandoned-cart-recovery", "reviews", "popups", "blog"] as const;
export type PluginId = (typeof PLUGIN_IDS)[number];

export type PluginDef = {
  id: PluginId;
  name: string;
  description: string;
  /** true only when a real feature exists in this codebase. */
  implemented: boolean;
  defaultEnabled: boolean;
};

export const PLUGINS: readonly PluginDef[] = [
  { id: "loyalty-points", name: "Loyalty points", description: "Reward customers with points on purchases.", implemented: false, defaultEnabled: false },
  { id: "abandoned-cart-recovery", name: "Abandoned cart recovery", description: "Remind shoppers about carts they left behind.", implemented: false, defaultEnabled: false },
  { id: "reviews", name: "Product reviews", description: "Customer ratings and reviews on product pages.", implemented: false, defaultEnabled: false },
  { id: "popups", name: "Popups", description: "Promotional and newsletter popups.", implemented: false, defaultEnabled: false },
  { id: "blog", name: "Blog", description: "Blog posts and the /blog section (existing feature).", implemented: true, defaultEnabled: true },
];

export function isPluginId(v: string): v is PluginId {
  return (PLUGIN_IDS as readonly string[]).includes(v);
}
