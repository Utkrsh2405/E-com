import Link from "next/link";
import type { CatalogProduct } from "@/lib/shop/catalog-engine";
import { productAvailable } from "@/lib/shop/catalog-engine";
import { discountPercent, LOW_STOCK_AT } from "@/lib/shop/variant-select";
import { Price } from "../market/Price";
import { ProductImage } from "../ProductImage";
import { WishlistButton } from "../product/WishlistButton";
import { Stars } from "../reviews/Stars";

export type CardPricing = { currency: string; taxIncluded: boolean; signedIn: boolean; wishlistIds: ReadonlySet<string> };

/** Product tile: price in the shopper's market currency, sale/low-stock/sold-out badges, hover image, wishlist heart. */
export function CatalogCard({ product: p, pricing, priority = false }: { product: CatalogProduct; pricing: CardPricing; priority?: boolean }) {
  const available = productAvailable(p);
  const sorted = [...p.variants].sort((a, b) => a.price - b.price);
  const cheapest = sorted[0];
  const varied = sorted.length > 1 && sorted[sorted.length - 1].price !== cheapest?.price;
  const pct = cheapest ? discountPercent(cheapest.price, cheapest.compare) : 0;
  const totalStock = p.variants.reduce((n, v) => n + Math.max(0, v.stock), 0);
  const low = available && p.trackInventory && !p.variants.some((v) => v.backorder) && totalStock > 0 && totalStock <= LOW_STOCK_AT;
  const backorder = !available ? false : p.trackInventory && totalStock === 0;

  return (
    <article className="group relative">
      <Link href={`/products/${p.slug}`} className="block rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
        <div className="relative overflow-hidden rounded-xl bg-surface-muted">
          <ProductImage image={p.image} priority={priority} sizes="(min-width: 1024px) 25vw, 50vw" className="aspect-square w-full transition duration-300 group-hover:scale-[1.03]" />
          {p.hoverImage && (
            <div className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100 max-md:hidden">
              <ProductImage image={p.hoverImage} className="h-full w-full" />
            </div>
          )}
          <div className="pointer-events-none absolute left-3 top-3 flex flex-col items-start gap-1.5">
            {!available && <span className="rounded-full bg-text px-2.5 py-1 text-xs font-medium text-surface">Sold out</span>}
            {available && pct > 0 && <span className="rounded-full bg-offer px-2.5 py-1 text-xs font-medium text-offer-foreground">Save {pct}%</span>}
            {low && <span className="rounded-full bg-warning-soft px-2.5 py-1 text-xs font-medium text-warning">Only {totalStock} left</span>}
            {backorder && <span className="rounded-full bg-info-soft px-2.5 py-1 text-xs font-medium text-info">Backorder</span>}
          </div>
        </div>
        <div className="mt-3 space-y-1">
          {p.vendor && <p className="text-[13px] text-muted">{p.vendor}</p>}
          <h3 className="text-[15px] font-medium leading-snug underline-offset-4 group-hover:underline">{p.title}</h3>
          {p.rating && <Stars value={p.rating.avg} count={p.rating.count} size={12} />}
          {cheapest ? (
            <Price price={{ pricePaise: cheapest.price, comparePaise: cheapest.compare, currency: pricing.currency }} prefix={varied ? "From" : undefined} size="sm" taxIncluded={pricing.taxIncluded ? true : undefined} />
          ) : (
            <span className="text-sm text-muted">Unavailable</span>
          )}
        </div>
      </Link>
      <div className="absolute right-3 top-3">
        <WishlistButton productId={p.id} signedIn={pricing.signedIn} initial={pricing.wishlistIds.has(p.id)} />
      </div>
    </article>
  );
}
