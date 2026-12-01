import type { Metadata } from "next";
import { isSafeUrl, type SeoDefaults } from "./schema";
import { safeCustomJsonLd, type JsonLdObject } from "./jsonld";

export type SeoMetaInput = {
  title?: string | null;
  description?: string | null;
  canonical?: string | null;
  jsonLd?: unknown;
} | null | undefined;

export type SeoFallback = {
  title: string;
  description?: string | null;
  /** Site-relative path used as canonical when SeoMeta has none, e.g. "/products/foo". */
  path?: string;
  image?: string | null;
  siteName?: string | null;
  defaults?: Pick<SeoDefaults, "siteName" | "defaultOgImage"> | null;
  noIndex?: boolean;
};

/**
 * Merge a SeoMeta row over fallbacks into Next Metadata. Canonical/image URLs that are not https or
 * safe relative paths are dropped. Relative URLs resolve against metadataBase (set it in the root layout
 * from NEXT_PUBLIC_SITE_URL).
 */
export function buildMetadata(seo: SeoMetaInput, fb: SeoFallback): Metadata {
  const title = seo?.title?.trim() || fb.title;
  const description = seo?.description?.trim() || fb.description?.trim() || undefined;
  const canonicalRaw = seo?.canonical?.trim() || fb.path;
  const canonical = canonicalRaw && isSafeUrl(canonicalRaw) ? canonicalRaw : undefined;
  const imageRaw = fb.image || fb.defaults?.defaultOgImage || undefined;
  const image = imageRaw && isSafeUrl(imageRaw) ? imageRaw : undefined;
  const siteName = fb.siteName ?? fb.defaults?.siteName ?? undefined;
  return {
    title,
    ...(description ? { description } : {}),
    ...(canonical ? { alternates: { canonical } } : {}),
    ...(fb.noIndex ? { robots: { index: false, follow: false } } : {}),
    openGraph: {
      title,
      ...(description ? { description } : {}),
      ...(canonical ? { url: canonical } : {}),
      ...(siteName ? { siteName } : {}),
      ...(image ? { images: [image] } : {}),
    },
    twitter: { card: image ? "summary_large_image" : "summary", title, ...(description ? { description } : {}) },
  };
}

/** Custom JSON-LD from a SeoMeta row, validated (null when absent/invalid). Render with <JsonLd/>. */
export function seoJsonLd(seo: SeoMetaInput): JsonLdObject | null {
  return safeCustomJsonLd(seo?.jsonLd);
}
