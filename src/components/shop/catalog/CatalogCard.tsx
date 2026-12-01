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
      <Link href={`/products/${p.slug}`} className="block focus-visible:outline-2 focus-visible:outline-ring">
        <div className="relative overflow-hidden rounded-lg bg-surface-muted">
          <ProductImage image={p.image} priority={priority} sizes="(min-width: 1024px) 25vw, 50vw" className="aspect-square w-full transition duration-300 group-hover:scale-[1.03]" />
          {p.hoverImage && (
            <div className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100 max-md:hidden">
              <ProductImage image={p.hoverImage} className="h-full w-full" />
            </div>
          )}
          <div className="pointer-events-none absolute left-2 top-2 flex flex-col items-start gap-1">
            {!available && <span className="rounded bg-text px-2 py-0.5 text-xs font-medium text-surface">Sold out</span>}
            {available && pct > 0 && <span className="rounded bg-danger px-2 py-0.5 text-xs font-medium text-white">Save {pct}%</span>}
            {low && <span className="rounded bg-warning-soft px-2 py-0.5 text-xs font-medium text-warning">Only {totalStock} left</span>}
            {backorder && <span className="rounded bg-info-soft px-2 py-0.5 text-xs font-medium text-info">Backorder</span>}
          </div>
        </div>
        <div className="mt-2 space-y-0.5">
          {p.vendor && <p className="text-xs uppercase tracking-wide text-muted">{p.vendor}</p>}
          <h3 className="text-sm font-medium leading-snug group-hover:underline">{p.title}</h3>
          {p.rating && <Stars value={p.rating.avg} count={p.rating.count} size={12} />}
          {cheapest ? (
            <Price price={{ pricePaise: cheapest.price, comparePaise: cheapest.compare, currency: pricing.currency }} prefix={varied ? "From" : undefined} size="sm" taxIncluded={pricing.taxIncluded ? true : undefined} />
          ) : (
            <span className="text-sm text-muted">Unavailable</span>
          )}
        </div>
      </Link>
      <div className="absolute right-2 top-2">
        <WishlistButton productId={p.id} signedIn={pricing.signedIn} initial={pricing.wishlistIds.has(p.id)} />
      </div>
    </article>
  );
}
