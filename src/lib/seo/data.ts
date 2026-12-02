import { publicWhere } from "@/lib/blog/visibility";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/lib/db";
import { DEFAULT_ROBOTS_BODY, EMPTY_SEO_DEFAULTS, ROBOTS_SLUG, SEO_DEFAULTS_SLUG, normalizePath, type SeoDefaults } from "./schema";

function asRecord(v: unknown): Record<string, unknown> {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}
const str = (v: unknown) => (typeof v === "string" && v.trim() ? v : null);

/** Uncached reads (admin forms must always show fresh data). */
export async function readSeoDefaults(): Promise<SeoDefaults> {
  const row = await db.pageLayout.findUnique({
    where: { type_slug: { type: "CUSTOM_PAGE", slug: SEO_DEFAULTS_SLUG } },
    select: { jsonBlocks: true },
  });
  const j = asRecord(row?.jsonBlocks);
  return {
    ...EMPTY_SEO_DEFAULTS,
    siteName: str(j.siteName),
    defaultOgImage: str(j.defaultOgImage),
    orgName: str(j.orgName),
    orgLogo: str(j.orgLogo),
    sameAs: Array.isArray(j.sameAs) ? j.sameAs.filter((x): x is string => typeof x === "string") : [],
  };
}

export async function readRobotsBody(): Promise<string | null> {
  const row = await db.pageLayout.findUnique({
    where: { type_slug: { type: "CUSTOM_PAGE", slug: ROBOTS_SLUG } },
    select: { jsonBlocks: true },
  });
  return str(asRecord(row?.jsonBlocks).body);
}

/** Cached, tag "seo" (revalidated when admin saves). Safe for public pages / generateMetadata. */
export async function getSeoDefaults(): Promise<SeoDefaults> {
  "use cache";
  cacheTag("seo");
  cacheLife("hours");
  return readSeoDefaults();
}

export async function getRobotsBody(): Promise<string> {
  "use cache";
  cacheTag("seo");
  cacheLife("hours");
  return (await readRobotsBody()) ?? DEFAULT_ROBOTS_BODY;
}

export type SitemapRow = { path: string; lastModified: Date | null };

/** Active products, collections, published blog posts and published custom pages. */
export async function getSitemapRows(): Promise<SitemapRow[]> {
  "use cache";
  cacheTag("sitemap", "products", "collections", "blog", "pages");
  cacheLife("minutes");
  const [products, collections, posts, pages] = await Promise.all([
    db.product.findMany({ where: { status: "ACTIVE" }, select: { slug: true, updatedAt: true }, take: 10000 }),
    db.collection.findMany({ select: { slug: true, updatedAt: true }, take: 5000 }),
    db.blogPost.findMany({ where: { ...publicWhere(new Date()), noindex: false }, select: { slug: true, publishedAt: true }, take: 10000 }),
    db.pageLayout.findMany({
      where: { type: "CUSTOM_PAGE", isPublished: true, slug: { not: null } },
      select: { slug: true, updatedAt: true },
      take: 5000,
    }),
  ]);
  const enc = (s: string) => encodeURIComponent(s);
  const rows: SitemapRow[] = [];
  for (const p of products) rows.push({ path: `/products/${enc(p.slug)}`, lastModified: p.updatedAt });
  for (const c of collections) rows.push({ path: `/collections/${enc(c.slug)}`, lastModified: c.updatedAt });
  for (const b of posts) rows.push({ path: `/blog/${enc(b.slug)}`, lastModified: b.publishedAt });
  for (const pg of pages) {
    if (pg.slug && !pg.slug.startsWith("__")) rows.push({ path: `/pages/${enc(pg.slug)}`, lastModified: pg.updatedAt });
  }
  return rows;
}

/** Redirect map for the proxy lookup route. Cached; tag "redirects". */
export async function getRedirectMap(): Promise<Record<string, { to: string; code: number }>> {
  "use cache";
  cacheTag("redirects");
  cacheLife("minutes");
  const rules = await db.redirectRule.findMany({ select: { fromPath: true, toPath: true, code: true }, take: 5000 });
  const map: Record<string, { to: string; code: number }> = {};
  for (const r of rules) map[normalizePath(r.fromPath)] = { to: r.toPath, code: r.code === 302 ? 302 : 301 };
  return map;
}
