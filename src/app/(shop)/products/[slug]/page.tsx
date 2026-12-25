import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { auth } from "@/auth";
import { renderProductTemplate } from "@/components/shop/templates";
import { ProductExtras } from "@/components/shop/product/ProductExtras";
import { getProductBySlug } from "@/lib/shop/data";
import { isValidSlug } from "@/lib/shop/format";
import { getShopPricing } from "@/lib/shop/pricing";
import { buildClientProduct } from "@/lib/shop/product-view";
import { buildProductJsonLd } from "@/lib/shop/jsonld";
import { getWishlistIds } from "@/lib/shop/wishlist-actions";
import { getReviewSummary, getReviews } from "@/lib/reviews/data";
import { resolveTemplateId } from "@/lib/design/resolve";
import { getSeoDefaults } from "@/lib/seo/data";
import { buildMetadata } from "@/lib/seo/metadata";
import { breadcrumbJsonLd, JsonLd } from "@/lib/seo/jsonld";
import { siteUrl } from "@/lib/seo/schema";
import { EventOnMount } from "@/components/tracking/EventOnMount";

type SP = Record<string, string | string[] | undefined>;
type Props = { params: Promise<{ slug: string }>; searchParams: Promise<SP> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { slug } = await params;
  if (!isValidSlug(slug)) return {};
  const p = await getProductBySlug(slug);
  if (!p) return {};
  return buildMetadata(p.seo, {
    title: p.title,
    description: p.description?.replace(/\s+/g, " ").slice(0, 160),
    path: `/products/${p.slug}`,
    image: p.images[0]?.url,
    defaults: await getSeoDefaults(),
  });
}

async function ProductContent({ params, searchParams }: Props) {
  const { slug } = await params;
  if (!isValidSlug(slug)) notFound();
  const product = await getProductBySlug(slug);
  if (!product) notFound();
  const sp = await searchParams;
  const variantParam = Array.isArray(sp.variant) ? sp.variant[0] : sp.variant;

  // Independent lookups run together so the page waits for the slowest one, not the sum of all of them.
  const [pricing, { signedIn, wishlistIds }, summary, reviewSample, templateId] = await Promise.all([
    getShopPricing(),
    auth()
      .catch(() => null)
      .then(async (session) => {
        const signedIn = !!session?.user?.id;
        return { signedIn, wishlistIds: signedIn ? await getWishlistIds() : [] };
      }),
    getReviewSummary(product.id),
    getReviews(product.id, 1),
    resolveTemplateId(product.templateId, "product"),
  ]);
  const rating = summary.count > 0 ? { avg: summary.average, count: summary.count } : null;

  const client = buildClientProduct(product, pricing, { signedIn, wishlisted: wishlistIds.includes(product.id), requestedVariant: variantParam });
  const url = `${siteUrl()}/products/${product.slug}`;
  const prices = client.variants.map((v) => v.price.pricePaise);
  const selected = client.variants.find((v) => v.id === client.initialVariantId) ?? client.variants.find((v) => !client.track || v.backorder || v.stock > 0) ?? client.variants[0] ?? null;

  const jsonLd = buildProductJsonLd({
    title: product.title,
    description: product.description,
    url,
    images: product.images.map((i) => i.url),
    brand: product.vendor,
    currency: pricing.currency,
    digits: pricing.digits,
    variants: client.variants.map((v) => ({ id: v.id, sku: v.sku, priceMinor: v.price.pricePaise, available: !client.track || v.backorder || v.stock > 0 })),
    rating,
    reviews: reviewSample.map((r) => ({ author: r.authorName, rating: r.rating, title: r.title, body: r.body, date: r.createdAt })),
  });

  const below = (
    <Suspense fallback={null}>
      <ProductExtras product={product} signedIn={signedIn} wishlistIds={wishlistIds} currentVariant={selected ? { id: selected.id, pricePaise: selected.price.pricePaise } : null} />
    </Suspense>
  );

  return (
    <>
      <JsonLd data={jsonLd} />
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "Home", path: "/" },
          { name: "Products", path: "/products" },
          { name: product.title, path: `/products/${product.slug}` },
        ])}
      />
      <EventOnMount
        name="ViewContent"
        data={{
          value: prices.length ? Math.min(...prices) / 100 : undefined,
          contentIds: product.variants.map((v) => v.sku),
          contents: client.variants.slice(0, 1).map((v) => ({ id: v.sku, quantity: 1, price: v.price.pricePaise / 100, name: product.title })),
        }}
        onceKey={product.id}
      />
      {renderProductTemplate(templateId, { product, client, country: pricing.country, rating, below })}
    </>
  );
}

export default function ProductPage(props: Props) {
  return (
    <Suspense fallback={<div className="mx-auto max-w-6xl animate-pulse p-6"><div className="grid grid-cols-1 gap-8 md:grid-cols-2"><div className="aspect-square rounded-lg bg-surface-muted" /><div className="space-y-4"><div className="h-8 w-3/4 rounded bg-surface-muted" /><div className="h-6 w-1/3 rounded bg-surface-muted" /><div className="h-12 rounded bg-surface-muted" /></div></div></div>}>
      <ProductContent {...props} />
    </Suspense>
  );
}
