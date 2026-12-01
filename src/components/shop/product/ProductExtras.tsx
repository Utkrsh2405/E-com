import Link from "next/link";
import { formatMoney } from "@/lib/markets/pricing";
import { getFrequentlyBoughtIds, getRelatedIds, loadCatalogProducts } from "@/lib/shop/catalog";
import { productAvailable } from "@/lib/shop/catalog-engine";
import type { ProductDetail } from "@/lib/shop/data";
import { getShopPricing } from "@/lib/shop/pricing";
import { CatalogCard } from "../catalog/CatalogCard";
import { ProductReviews } from "../reviews/ProductReviews";
import { FrequentlyBought, type BundleItem } from "./FrequentlyBought";
import { RecentlyViewed } from "./RecentlyViewed";

/** Below-the-fold sections. Runtime data (market): render inside <Suspense>. */
export async function ProductExtras({ product, signedIn, wishlistIds, currentVariant }: { product: ProductDetail; signedIn: boolean; wishlistIds: string[]; currentVariant: { id: string; pricePaise: number } | null }) {
  const sp = await getShopPricing();
  const [all, fbtIds] = await Promise.all([loadCatalogProducts(sp), getFrequentlyBoughtIds(product.id)]);
  const byId = new Map(all.map((p) => [p.id, p]));
  const pricing = { currency: sp.currency, taxIncluded: sp.taxIncluded, signedIn, wishlistIds: new Set(wishlistIds) };

  const relatedIds = await getRelatedIds(product.id, { type: product.productType, vendor: product.vendor, tags: product.tags }, all);
  const related = relatedIds.map((id) => byId.get(id)).filter((p): p is NonNullable<typeof p> => !!p && productAvailable(p)).slice(0, 4);

  const bundle: BundleItem[] = [];
  const self = byId.get(product.id);
  if (self && currentVariant) {
    const v = self.variants.find((x) => x.id === currentVariant.id) ?? self.variants[0];
    bundle.push({ productId: self.id, variantId: v.id, title: self.title, slug: self.slug, image: self.image ? { url: self.image.url, alt: self.image.alt } : null, priceText: formatMoney(v.price, sp.currency), pricePaise: v.price, currency: sp.currency });
    for (const id of fbtIds) {
      const p = byId.get(id);
      const v2 = p?.variants.filter((x) => x.stock > 0 || x.backorder || !p.trackInventory).sort((a, b) => a.price - b.price)[0];
      if (!p || !v2) continue;
      bundle.push({ productId: p.id, variantId: v2.id, title: p.title, slug: p.slug, image: p.image ? { url: p.image.url, alt: p.image.alt } : null, priceText: formatMoney(v2.price, sp.currency), pricePaise: v2.price, currency: sp.currency });
    }
  }

  return (
    <>
      {bundle.length > 1 && <FrequentlyBought items={bundle} />}
      <ProductReviews productId={product.id} />
      {related.length > 0 && (
        <section aria-labelledby="related-h" className="border-t border-border py-10">
          <div className="mb-4 flex items-end justify-between">
            <h2 id="related-h" className="text-xl font-semibold">You may also like</h2>
            {product.productType && <Link href={`/products?type=${encodeURIComponent(product.productType)}`} className="text-sm underline">View all</Link>}
          </div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-4">
            {related.map((p) => (
              <CatalogCard key={p.id} product={p} pricing={pricing} />
            ))}
          </div>
        </section>
      )}
      <RecentlyViewed currentId={product.id} />
    </>
  );
}
