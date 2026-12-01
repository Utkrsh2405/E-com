import type { Metadata } from "next";
import { safeHref } from "@/components/blocks/safe-core";
import type { PageSettings } from "./settings-shared";

/**
 * Builds Next metadata from validated page settings. Everything is a plain string (title, description) or passes safeHref (share image);
 * the fallback title is used when the page has no custom title.
 */
export function pageMetadata(s: PageSettings, fallbackTitle: string): Metadata {
  const title = s.title || fallbackTitle;
  const description = s.description || undefined;
  const image = safeHref(s.ogImage);
  const md: Metadata = { title };
  if (description) md.description = description;
  md.openGraph = { title, ...(description ? { description } : {}), ...(image ? { images: [{ url: image }] } : {}) };
  if (image) md.twitter = { card: "summary_large_image", title, ...(description ? { description } : {}), images: [image] };
  if (s.noindex) md.robots = { index: false, follow: false };
  return md;
}
