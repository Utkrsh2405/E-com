// Server-side: ProductDetail + market pricing -> the serialisable payload consumed by the product client components.
import type { ProductDetail } from "./data";
import { priceVariant, type ShopPricing } from "./pricing";
import { isValidSlug } from "./format";
import type { ClientProduct } from "@/components/shop/product/ProductState";

/** Products without defined options but several variants still get a selector (by variant title/SKU). */
export function normalizeOptions(product: Pick<ProductDetail, "options" | "variants">) {
  if (product.options.length > 0 || product.variants.length <= 1) {
    return { options: product.options, optsOf: (v: ProductDetail["variants"][number]) => v.opts };
  }
  const labels = product.variants.map((v) => v.title ?? v.sku);
  return {
    options: [{ name: "Variant", values: [...new Set(labels)] }],
    optsOf: (v: ProductDetail["variants"][number]) => [v.title ?? v.sku],
  };
}

export function buildClientProduct(
  product: ProductDetail,
  sp: ShopPricing,
  extra: { signedIn: boolean; wishlisted: boolean; requestedVariant?: string | null },
): ClientProduct {
  const { options, optsOf } = normalizeOptions(product);
  const requested = extra.requestedVariant && /^[A-Za-z0-9_-]{1,64}$/.test(extra.requestedVariant) ? extra.requestedVariant : null;
  return {
    id: product.id,
    title: product.title,
    slug: product.slug,
    track: product.trackInventory,
    requiresShipping: product.requiresShipping,
    options,
    variants: product.variants.map((v) => ({
      id: v.id,
      sku: v.sku,
      title: v.title,
      stock: v.stock,
      backorder: v.allowBackorder,
      opts: optsOf(v),
      imageMediaId: v.imageMediaId,
      price: (({ pricePaise, comparePaise, currency }) => ({ pricePaise, comparePaise, currency }))(priceVariant(sp, v)),
    })),
    images: product.images,
    taxIncluded: sp.taxIncluded,
    signedIn: extra.signedIn,
    wishlisted: extra.wishlisted,
    initialVariantId: requested && product.variants.some((v) => v.id === requested) ? requested : null,
  };
}

export { isValidSlug };
