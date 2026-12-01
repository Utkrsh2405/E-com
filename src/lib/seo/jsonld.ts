import { createElement, type ReactElement } from "react";
import { MAX_JSONLD_BYTES, siteUrl, type SeoDefaults } from "./schema";

export type JsonLdObject = Record<string, unknown>;

/** Serialize JSON for embedding in a <script>: escape "<", ">", "&" and line separators as unicode escapes. */
export function safeJsonLdString(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(new RegExp(String.fromCharCode(0x2028), "g"), "\\u2028")
    .replace(new RegExp(String.fromCharCode(0x2029), "g"), "\\u2029");
}

/**
 * Server component rendering JSON-LD. The only place dangerouslySetInnerHTML is used; the payload is
 * JSON.stringify output with <, > and & escaped, so it cannot close the script tag or inject markup.
 */
export function JsonLd({ data }: { data: JsonLdObject | JsonLdObject[] | null | undefined }): ReactElement | null {
  if (!data || (Array.isArray(data) && data.length === 0)) return null;
  return createElement("script", {
    type: "application/ld+json",
    dangerouslySetInnerHTML: { __html: safeJsonLdString(data) },
  });
}

/**
 * Validate admin-authored custom JSON-LD (string or already-parsed value). Must be a plain JSON object
 * (not array/primitive) under the size cap. Returns null when empty; throws Error with a message when invalid.
 */
export function parseCustomJsonLd(input: unknown): JsonLdObject | null {
  if (input === null || input === undefined) return null;
  let value: unknown = input;
  if (typeof input === "string") {
    if (!input.trim()) return null;
    if (input.length > MAX_JSONLD_BYTES) throw new Error(`JSON-LD exceeds ${MAX_JSONLD_BYTES} characters`);
    try {
      value = JSON.parse(input);
    } catch {
      throw new Error("JSON-LD is not valid JSON");
    }
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("JSON-LD must be a JSON object");
  if (JSON.stringify(value).length > MAX_JSONLD_BYTES) throw new Error(`JSON-LD exceeds ${MAX_JSONLD_BYTES} characters`);
  return value as JsonLdObject;
}

/** Non-throwing variant for render paths: returns null if the stored value is invalid. */
export function safeCustomJsonLd(input: unknown): JsonLdObject | null {
  try {
    return parseCustomJsonLd(input);
  } catch {
    return null;
  }
}

const abs = (u: string) => (u.startsWith("/") ? siteUrl() + u : u);
const rupees = (paise: number) => (paise / 100).toFixed(2);

export type ProductJsonLdInput = {
  title: string;
  slug: string;
  description?: string | null;
  images?: string[];
  sku?: string | null;
  brand?: string | null;
  minPricePaise: number | null;
  maxPricePaise?: number | null;
  currency?: string;
  inStock: boolean;
  /** Path override; defaults to /products/{slug} */
  path?: string;
};

export function productJsonLd(p: ProductJsonLdInput): JsonLdObject {
  const url = siteUrl() + (p.path ?? `/products/${encodeURIComponent(p.slug)}`);
  const currency = p.currency ?? "INR";
  const availability = p.inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock";
  let offers: JsonLdObject | undefined;
  if (p.minPricePaise !== null) {
    const max = p.maxPricePaise ?? p.minPricePaise;
    offers =
      max > p.minPricePaise
        ? { "@type": "AggregateOffer", priceCurrency: currency, lowPrice: rupees(p.minPricePaise), highPrice: rupees(max), availability, url }
        : { "@type": "Offer", priceCurrency: currency, price: rupees(p.minPricePaise), availability, url };
  }
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.title,
    url,
    ...(p.description ? { description: p.description.slice(0, 5000) } : {}),
    ...(p.images?.length ? { image: p.images.slice(0, 10).map(abs) } : {}),
    ...(p.sku ? { sku: p.sku } : {}),
    ...(p.brand ? { brand: { "@type": "Brand", name: p.brand } } : {}),
    ...(offers ? { offers } : {}),
  };
}

export function breadcrumbJsonLd(items: { name: string; path: string }[]): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: it.name,
      item: siteUrl() + it.path,
    })),
  };
}

export function organizationJsonLd(d: Pick<SeoDefaults, "orgName" | "orgLogo" | "sameAs" | "siteName">): JsonLdObject | null {
  const name = d.orgName ?? d.siteName;
  if (!name) return null;
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name,
    url: siteUrl(),
    ...(d.orgLogo ? { logo: abs(d.orgLogo) } : {}),
    ...(d.sameAs.length ? { sameAs: d.sameAs } : {}),
  };
}
