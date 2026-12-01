// Mirrors the registry keys in src/components/shop/templates/index.ts (kept dependency-free so it is safe to import anywhere).
export const PRODUCT_TEMPLATE_IDS = ["default", "sticky-gallery", "full-bleed-hero", "split-screen"] as const;
export const COLLECTION_TEMPLATE_IDS = ["default", "grid-4", "editorial-lookbook", "sidebar-filter"] as const;

export type ProductTemplateId = (typeof PRODUCT_TEMPLATE_IDS)[number];
export type CollectionTemplateId = (typeof COLLECTION_TEMPLATE_IDS)[number];
export type TemplateKind = "product" | "collection";
export type DesignDefaults = { product: ProductTemplateId; collection: CollectionTemplateId };

export const DESIGN_DEFAULTS_SLUG = "__design-defaults";
export const FALLBACK_DEFAULTS: DesignDefaults = { product: "default", collection: "default" };
