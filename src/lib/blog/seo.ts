import type { Metadata } from "next";
import { isSafeUrl } from "./schema";

/** Pure SEO helpers for blog posts (no server-only imports so the admin editor can use them live). */

export const WORDS_PER_MINUTE = 220;

/** Strip markdown syntax to plain text. */
export function plainText(md: string): string {
  return md
    .replace(/\r\n?/g, "\n")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^\s{0,3}#{1,6}\s+/gm, "")
    .replace(/^\s*(?:[-*]|\d+[.)])\s+/gm, "")
    .replace(/[*_`>]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function wordCount(md: string): number {
  const t = plainText(md);
  return t ? t.split(" ").length : 0;
}

export function readingMinutes(body: string): number {
  return Math.max(1, Math.ceil(wordCount(body) / WORDS_PER_MINUTE));
}

export function autoExcerpt(body: string, n = 160): string {
  const t = plainText(body);
  if (t.length <= n) return t;
  const cut = t.slice(0, n - 1);
  const sp = cut.lastIndexOf(" ");
  return `${(sp > n * 0.6 ? cut.slice(0, sp) : cut).trimEnd()}…`;
}

export type Heading = { level: 2 | 3 | 4; text: string; id: string };

export function headingId(text: string, used: Set<string> = new Set()): string {
  const base =
    text
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "section";
  let id = base;
  for (let i = 2; used.has(id); i++) id = `${base}-${i}`;
  used.add(id);
  return id;
}

/** Headings in body order; markdown # maps to h2 (page title is the h1), matching render.tsx. */
export function extractHeadings(body: string): Heading[] {
  const used = new Set<string>();
  const out: Heading[] = [];
  for (const line of body.replace(/\r\n?/g, "\n").split("\n")) {
    const m = /^(#{1,3})\s+(.+)$/.exec(line);
    if (!m) continue;
    const text = plainText(m[2]);
    out.push({ level: (m[1].length + 1) as 2 | 3 | 4, text, id: headingId(text, used) });
  }
  return out;
}

export function internalLinkCount(body: string): number {
  let n = 0;
  for (const m of body.matchAll(/(?<!!)\[[^\]]+\]\(([^)\s]+)\)/g)) if (m[1].startsWith("/") && !m[1].startsWith("//")) n++;
  return n;
}

export function firstParagraph(body: string): string {
  for (const block of body.replace(/\r\n?/g, "\n").split(/\n\s*\n/)) {
    const t = block.trim();
    if (t && !/^#{1,6}\s/.test(t)) return plainText(t);
  }
  return "";
}

export type SeoCheck = { id: string; label: string; status: "good" | "warn" | "bad"; tip: string };
export type SeoInput = {
  title: string;
  slug: string;
  body: string;
  excerpt?: string | null;
  featuredImage?: string | null;
  featuredImageAlt?: string | null;
  seoTitle?: string | null;
  seoDescription?: string | null;
  seoKeywords?: string[];
};

export function effectiveTitle(p: Pick<SeoInput, "title" | "seoTitle">): string {
  return (p.seoTitle?.trim() || p.title).trim();
}
export function effectiveDescription(p: Pick<SeoInput, "body" | "excerpt" | "seoDescription">, n = 160): string {
  return p.seoDescription?.trim() || p.excerpt?.trim() || autoExcerpt(p.body, n);
}

const WEIGHT = { good: 1, warn: 0.5, bad: 0 } as const;

export function seoScore(p: SeoInput): { score: number; checks: SeoCheck[] } {
  const checks: SeoCheck[] = [];
  const add = (id: string, label: string, status: SeoCheck["status"], tip: string) => checks.push({ id, label, status, tip });

  const title = effectiveTitle(p);
  const tl = title.length;
  add(
    "title-length",
    "Title length",
    tl >= 30 && tl <= 60 ? "good" : tl === 0 ? "bad" : "warn",
    tl >= 30 && tl <= 60 ? `${tl} characters, ideal.` : `${tl} characters. Aim for 30-60 so it is not cut off in search results.`,
  );

  const desc = (p.seoDescription ?? "").trim();
  const dl = desc.length;
  add(
    "description-length",
    "Meta description",
    dl >= 70 && dl <= 160 ? "good" : dl === 0 ? "bad" : "warn",
    dl === 0 ? "Write a meta description (70-160 characters) to control the search snippet." : dl >= 70 && dl <= 160 ? `${dl} characters, ideal.` : `${dl} characters. Aim for 70-160.`,
  );

  const kws = (p.seoKeywords ?? []).map((k) => k.toLowerCase()).filter(Boolean);
  if (kws.length === 0) {
    add("keyword-set", "Focus keyword", "warn", "Add at least one keyword to check where it appears.");
  } else {
    const k = kws[0];
    const slugText = p.slug.replace(/-/g, " ").toLowerCase();
    const where: [string, string, string][] = [
      ["keyword-title", "Keyword in title", title.toLowerCase()],
      ["keyword-description", "Keyword in meta description", (desc || effectiveDescription(p)).toLowerCase()],
      ["keyword-intro", "Keyword in first paragraph", firstParagraph(p.body).toLowerCase()],
      ["keyword-slug", "Keyword in URL", slugText],
    ];
    for (const [id, label, text] of where) {
      const has = text.includes(k);
      add(id, label, has ? "good" : "warn", has ? `"${k}" found.` : `Use "${k}" here.`);
    }
  }

  const hasImg = !!p.featuredImage;
  add("image", "Featured image", hasImg ? "good" : "warn", hasImg ? "Set." : "Add a featured image for sharing and previews.");
  if (hasImg) {
    const hasAlt = !!p.featuredImageAlt?.trim();
    add("image-alt", "Image alt text", hasAlt ? "good" : "bad", hasAlt ? "Set." : "Describe the featured image for accessibility and image search.");
  }

  const hasEx = !!p.excerpt?.trim();
  add("excerpt", "Excerpt", hasEx ? "good" : "warn", hasEx ? "Set." : "Write a short excerpt; otherwise one is generated from the body.");

  const headings = extractHeadings(p.body).length;
  add("headings", "Headings", headings >= 2 ? "good" : headings === 1 ? "warn" : "bad", headings >= 2 ? `${headings} headings.` : "Use at least 2 headings to structure the post.");

  const links = internalLinkCount(p.body);
  add("internal-links", "Internal links", links >= 1 ? "good" : "warn", links >= 1 ? `${links} internal link(s).` : "Link to a product, collection or other post on this site.");

  const words = wordCount(p.body);
  add("word-count", "Length", words >= 300 ? "good" : words >= 150 ? "warn" : "bad", `${words} words. ${words >= 300 ? "Good depth." : "Aim for 300 or more."}`);

  const score = Math.round((checks.reduce((s, c) => s + WEIGHT[c.status], 0) / checks.length) * 100);
  return { score, checks };
}

export function truncate(s: string, max: number): string {
  return s.length <= max ? s : `${s.slice(0, max - 1).trimEnd()}…`;
}

/** Google-like preview text (title ~60 chars, description ~160). */
export function serpPreview(p: SeoInput, siteUrl: string) {
  const host = siteUrl.replace(/\/+$/, "").replace(/^https?:\/\//, "");
  return {
    title: truncate(effectiveTitle(p), 60),
    description: truncate(effectiveDescription(p), 160),
    url: `${host}/blog/${p.slug}`,
    breadcrumb: `${host} › blog › ${p.slug}`,
  };
}

export type ArticleSource = SeoInput & {
  publishedAt: Date | string | null;
  updatedAt?: Date | string | null;
  authorName?: string | null;
  category?: string | null;
  tags?: string[];
  canonicalUrl?: string | null;
  ogImage?: string | null;
  noindex?: boolean;
};

const abs = (siteUrl: string, u: string | null | undefined): string | undefined => {
  if (!u || !isSafeUrl(u)) return undefined;
  return u.startsWith("/") ? `${siteUrl.replace(/\/+$/, "")}${u}` : u;
};
const iso = (d: Date | string | null | undefined) => (d ? new Date(d).toISOString() : undefined);

export function postUrl(siteUrl: string, slug: string): string {
  return `${siteUrl.replace(/\/+$/, "")}/blog/${slug}`;
}

export function buildArticleJsonLd(p: ArticleSource, siteUrl: string, publisherName?: string) {
  const image = abs(siteUrl, p.ogImage || p.featuredImage);
  const url = abs(siteUrl, p.canonicalUrl) ?? postUrl(siteUrl, p.slug);
  return {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: truncate(effectiveTitle(p), 110),
    description: effectiveDescription(p),
    ...(image ? { image: [image] } : {}),
    datePublished: iso(p.publishedAt),
    dateModified: iso(p.updatedAt ?? p.publishedAt),
    ...(p.authorName ? { author: { "@type": "Person", name: p.authorName } } : {}),
    ...(publisherName ? { publisher: { "@type": "Organization", name: publisherName } } : {}),
    ...(p.category ? { articleSection: p.category } : {}),
    ...(p.seoKeywords?.length ? { keywords: p.seoKeywords.join(", ") } : p.tags?.length ? { keywords: p.tags.join(", ") } : {}),
    wordCount: wordCount(p.body),
    mainEntityOfPage: { "@type": "WebPage", "@id": url },
  };
}

/** Serialize JSON-LD safely for a script tag. */
export function jsonLdString(obj: unknown): string {
  return JSON.stringify(obj).replace(/</g, "\\u003c");
}

export function buildPostMetadata(p: ArticleSource, siteUrl: string): Metadata {
  const title = effectiveTitle(p);
  const description = effectiveDescription(p);
  const image = abs(siteUrl, p.ogImage || p.featuredImage);
  const canonical = abs(siteUrl, p.canonicalUrl) ?? postUrl(siteUrl, p.slug);
  const md: Metadata = {
    title,
    description,
    alternates: { canonical },
    openGraph: {
      type: "article",
      title,
      description,
      url: canonical,
      ...(p.publishedAt ? { publishedTime: iso(p.publishedAt) } : {}),
      ...(p.updatedAt ? { modifiedTime: iso(p.updatedAt) } : {}),
      ...(p.authorName ? { authors: [p.authorName] } : {}),
      ...(p.tags?.length ? { tags: p.tags } : {}),
      ...(image ? { images: [{ url: image, ...(p.featuredImageAlt ? { alt: p.featuredImageAlt } : {}) }] } : {}),
    },
    twitter: { card: image ? "summary_large_image" : "summary", title, description, ...(image ? { images: [image] } : {}) },
  };
  if (p.seoKeywords?.length) md.keywords = p.seoKeywords;
  if (p.noindex) md.robots = { index: false, follow: false };
  return md;
}
