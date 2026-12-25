import { responsive } from "@/lib/media/responsive";
import Link from "next/link";
import type { ReactNode } from "react";
import type { ProductDetail } from "@/lib/shop/data";
import type { ClientProduct } from "../product/ProductState";
import { ProductStateProvider } from "../product/ProductState";
import { ProductGallery } from "../product/ProductGallery";
import { ProductPurchase } from "../product/ProductPurchase";
import { DeliveryEstimate } from "../product/DeliveryEstimate";
import { Stars } from "../reviews/Stars";

export type ProductTemplateProps = {
  product: ProductDetail;
  client: ClientProduct;
  country: string;
  rating: { avg: number; count: number } | null;
  /** Below-the-fold server sections (FBT, reviews, related, recently viewed). */
  below: ReactNode;
};

function Breadcrumbs({ title, type }: { title: string; type: string | null }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-5 text-[13px] text-muted">
      <ol className="flex flex-wrap items-center gap-1">
        <li><Link href="/" className="hover:underline">Home</Link></li>
        <li aria-hidden>/</li>
        <li><Link href="/products" className="hover:underline">Products</Link></li>
        {type && (
          <>
            <li aria-hidden>/</li>
            <li><Link href={`/products?type=${encodeURIComponent(type)}`} className="hover:underline">{type}</Link></li>
          </>
        )}
        <li aria-hidden>/</li>
        <li aria-current="page" className="max-w-[16rem] truncate text-text">{title}</li>
      </ol>
    </nav>
  );
}

const acc = "group border-b border-border py-4";
const accSum = "flex cursor-pointer list-none items-center justify-between text-[15px] font-medium";

function Info({ product, client, country, rating, hideTitle = false }: ProductTemplateProps & { hideTitle?: boolean }) {
  return (
    <div className="space-y-7">
      <div>
        <Breadcrumbs title={product.title} type={product.productType} />
        {product.vendor && (
          <Link href={`/products?vendor=${encodeURIComponent(product.vendor)}`} className="text-sm font-medium text-muted hover:underline">
            {product.vendor}
          </Link>
        )}
        {!hideTitle && <h1 className="mt-1.5 text-3xl font-semibold leading-tight sm:text-4xl">{product.title}</h1>}
        {rating && (
          <a href="#reviews" className="mt-2 inline-block">
            <Stars value={rating.avg} count={rating.count} />
          </a>
        )}
      </div>
      <ProductPurchase />
      <DeliveryEstimate country={country} />
      <div>
        {product.description && (
          <details open className={acc}>
            <summary className={accSum}>Description <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4 shrink-0 text-muted transition-transform group-open:rotate-180" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg></summary>
            <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-muted">{product.description}</p>
          </details>
        )}
        {product.metafields.length > 0 && (
          <details className={acc}>
            <summary className={accSum}>Details <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4 shrink-0 text-muted transition-transform group-open:rotate-180" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg></summary>
            <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
              {product.metafields.map((m) => (
                <div key={m.key} className="contents">
                  <dt className="text-muted">{m.label}</dt>
                  <dd>{m.value}</dd>
                </div>
              ))}
            </dl>
          </details>
        )}
        <details className={acc}>
          <summary className={accSum}>Shipping <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4 shrink-0 text-muted transition-transform group-open:rotate-180" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg></summary>
          <p className="mt-2 text-sm text-muted">Delivery cost and timing are estimated above for your location and confirmed at checkout.{client.requiresShipping ? "" : " This item does not require shipping."}</p>
        </details>
        <details className={acc}>
          <summary className={accSum}>Returns &amp; support <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4 shrink-0 text-muted transition-transform group-open:rotate-180" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg></summary>
          <p className="mt-2 text-sm text-muted">Something wrong with your order? Contact us and quote your order number; eligibility follows the store&apos;s returns policy.</p>
        </details>
      </div>
    </div>
  );
}

export function DefaultProduct(p: ProductTemplateProps) {
  return (
    <ProductStateProvider product={p.client}>
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-10">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:gap-14">
          <ProductGallery />
          <Info {...p} />
        </div>
        {p.below}
      </div>
    </ProductStateProvider>
  );
}

export function StickyGalleryProduct(p: ProductTemplateProps) {
  return (
    <ProductStateProvider product={p.client}>
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-10">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-[1fr_26rem]">
          <ProductGallery layout="stack" />
          <div className="md:sticky md:top-6 md:self-start">
            <Info {...p} />
          </div>
        </div>
        {p.below}
      </div>
    </ProductStateProvider>
  );
}

export function FullBleedHeroProduct(p: ProductTemplateProps) {
  const hero = p.product.images[0];
  return (
    <ProductStateProvider product={p.client}>
      <div>
        <div className="relative">
          {hero ? (
            // eslint-disable-next-line @next/next/no-img-element -- admin-configured media hosts
            <img {...responsive(hero.url)} alt={hero.alt ?? p.product.title} width={hero.width ?? 1600} height={hero.height ?? 900} fetchPriority="high" className="h-[60vh] w-full object-cover" />
          ) : (
            <div className="h-[40vh] w-full bg-surface-muted" />
          )}
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-6 sm:p-8">
            <h1 className="mx-auto max-w-5xl text-3xl font-semibold text-white sm:text-4xl">{p.product.title}</h1>
          </div>
        </div>
        <div className="mx-auto max-w-5xl p-4 sm:p-6">
          <div className="grid grid-cols-1 gap-8 md:grid-cols-[1fr_24rem]">
            <ProductGallery />
            <Info {...p} hideTitle />
          </div>
          {p.below}
        </div>
      </div>
    </ProductStateProvider>
  );
}

export function SplitScreenProduct(p: ProductTemplateProps) {
  return (
    <ProductStateProvider product={p.client}>
      <div className="grid grid-cols-1 min-h-[80vh] md:grid-cols-2">
        <div className="p-4 sm:p-8">
          <ProductGallery />
        </div>
        <div className="flex items-start p-4 sm:p-8 md:p-12">
          <Info {...p} />
        </div>
      </div>
      <div className="mx-auto max-w-6xl px-4 sm:px-6">{p.below}</div>
    </ProductStateProvider>
  );
}
