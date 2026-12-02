import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/lib/db";
import { siteUrl } from "@/lib/seo/schema";
import { getSetting, settingTag } from "@/lib/settings/store";
import { buildEntries, layoutFor, type RawEntry, type SitemapEntry, type SitemapLayout } from "./sitemap-build";
import { SITEMAP_KEY, parseSitemapConfig, type SitemapConfig } from "./sitemap-config";

const enc = encodeURIComponent;
const MAX_PER_TYPE = 50_000;

export const readSitemapConfig = (): Promise<SitemapConfig> => getSetting(SITEMAP_KEY, parseSitemapConfig, parseSitemapConfig(null));

/** Raw URL candidates from the database (storefront-visible content only). Failures yield an empty list. */
export async function loadRawEntries(): Promise<RawEntry[]> {
  try {
    const [products, collections, posts, pages] = await Promise.all([
      db.product.findMany({
        where: { status: "ACTIVE", OR: [{ publishedAt: null }, { publishedAt: { lte: new Date() } }] },
        select: { slug: true, updatedAt: true, media: { select: { media: { select: { url: true } } }, orderBy: { position: "asc" }, take: 5 } },
        take: MAX_PER_TYPE,
      }),
      db.collection.findMany({ select: { slug: true, updatedAt: true }, take: MAX_PER_TYPE }),
      db.blogPost.findMany({ where: { status: { in: ["PUBLISHED", "SCHEDULED"] }, noindex: false, publishedAt: { not: null, lte: new Date() } }, select: { slug: true, publishedAt: true }, take: MAX_PER_TYPE }),
      db.pageLayout.findMany({ where: { type: "CUSTOM_PAGE", isPublished: true, slug: { not: null } }, select: { slug: true, updatedAt: true }, take: MAX_PER_TYPE }),
    ]);
    const base = siteUrl();
    const abs = (u: string) => (u.startsWith("/") ? base + u : u);
    const raw: RawEntry[] = [{ type: "home", path: "/", lastModified: null }];
    for (const p of products)
      raw.push({ type: "products", path: `/products/${enc(p.slug)}`, lastModified: p.updatedAt.toISOString(), images: p.media.map((m) => abs(m.media.url)).filter((u) => u.startsWith("https://") || u.startsWith("http://localhost")) });
    for (const c of collections) raw.push({ type: "collections", path: `/collections/${enc(c.slug)}`, lastModified: c.updatedAt.toISOString() });
    for (const b of posts) raw.push({ type: "blog", path: `/blog/${enc(b.slug)}`, lastModified: b.publishedAt ? b.publishedAt.toISOString() : null });
    for (const pg of pages) if (pg.slug && !pg.slug.startsWith("__")) raw.push({ type: "pages", path: `/pages/${enc(pg.slug)}`, lastModified: pg.updatedAt.toISOString() });
    return raw;
  } catch {
    return [{ type: "home", path: "/", lastModified: null }];
  }
}

export type SitemapPlan = {
  config: SitemapConfig;
  entries: SitemapEntry[];
  layout: SitemapLayout;
  skipped: { reason: string; count: number }[];
  counts: Record<string, number>;
};

/** Uncached plan for the admin page (always fresh). */
export async function computeSitemapPlan(): Promise<SitemapPlan> {
  const [config, raw] = await Promise.all([readSitemapConfig(), loadRawEntries()]);
  const { entries, skipped } = buildEntries(raw, config, siteUrl());
  const counts: Record<string, number> = {};
  for (const r of raw) counts[r.type] = (counts[r.type] ?? 0) + 1;
  return { config, entries, layout: layoutFor(entries.length, config.splitSize), skipped, counts };
}

/** Cached plan for the public routes. Tags: sitemap + content tags + the config setting. */
export async function getSitemapPlan(): Promise<SitemapPlan> {
  "use cache";
  cacheTag("sitemap", "products", "collections", "blog", "pages", settingTag(SITEMAP_KEY));
  cacheLife("minutes");
  return computeSitemapPlan();
}

/** Cached IndexNow key for the key-file route (tag: sitemap-config setting). */
export async function getIndexNowKey(): Promise<string> {
  "use cache";
  cacheTag(settingTag(SITEMAP_KEY));
  cacheLife("hours");
  return (await readSitemapConfig()).indexNow.key;
}
