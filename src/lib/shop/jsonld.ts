// Pure schema.org builders for the product page (rendered through <JsonLd/>, which escapes the payload).
export type JsonLdVariant = { sku: string; priceMinor: number; available: boolean; id: string };

export type ProductLdInput = {
  title: string;
  description?: string | null;
  url: string;
  images: string[];
  brand?: string | null;
  currency: string;
  digits: number;
  variants: JsonLdVariant[];
  rating?: { avg: number; count: number } | null;
  reviews?: { author: string; rating: number; title?: string | null; body: string; date: string }[];
};

export const majorString = (minor: number, digits: number) => (minor / 10 ** digits).toFixed(digits);

export function buildProductJsonLd(i: ProductLdInput): Record<string, unknown> {
  const offers = i.variants.slice(0, 50).map((v) => ({
    "@type": "Offer",
    sku: v.sku,
    url: `${i.url}${i.url.includes("?") ? "&" : "?"}variant=${encodeURIComponent(v.id)}`,
    priceCurrency: i.currency,
    price: majorString(v.priceMinor, i.digits),
    availability: v.available ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
    itemCondition: "https://schema.org/NewCondition",
  }));
  const prices = i.variants.map((v) => v.priceMinor);
  const anyAvailable = i.variants.some((v) => v.available);
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: i.title,
    url: i.url,
    ...(i.description ? { description: i.description.slice(0, 5000) } : {}),
    ...(i.images.length ? { image: i.images.slice(0, 10) } : {}),
    ...(i.variants[0] ? { sku: i.variants[0].sku } : {}),
    ...(i.brand ? { brand: { "@type": "Brand", name: i.brand } } : {}),
    ...(offers.length === 1
      ? { offers: offers[0] }
      : offers.length > 1
        ? {
            offers: {
              "@type": "AggregateOffer",
              priceCurrency: i.currency,
              lowPrice: majorString(Math.min(...prices), i.digits),
              highPrice: majorString(Math.max(...prices), i.digits),
              offerCount: offers.length,
              availability: anyAvailable ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
              offers,
            },
          }
        : {}),
    ...(i.rating && i.rating.count > 0
      ? { aggregateRating: { "@type": "AggregateRating", ratingValue: i.rating.avg, reviewCount: i.rating.count, bestRating: 5, worstRating: 1 } }
      : {}),
    ...(i.reviews?.length
      ? {
          review: i.reviews.slice(0, 5).map((r) => ({
            "@type": "Review",
            author: { "@type": "Person", name: r.author },
            datePublished: r.date.slice(0, 10),
            reviewRating: { "@type": "Rating", ratingValue: r.rating, bestRating: 5, worstRating: 1 },
            ...(r.title ? { name: r.title } : {}),
            reviewBody: r.body.slice(0, 1000),
          })),
        }
      : {}),
  };
}
