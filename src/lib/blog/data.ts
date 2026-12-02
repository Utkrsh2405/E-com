import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/lib/db";
import { autoExcerpt } from "./seo";
import { publicWhere } from "./visibility";

export type BlogListItem = {
  id: string;
  title: string;
  slug: string;
  publishedAt: string;
  excerpt: string;
  featuredImage: string | null;
  featuredImageAlt: string | null;
  authorName: string | null;
  category: string | null;
  tags: string[];
  readingMinutes: number;
  /** Kept for older callers: a short plain-text preview. */
  body: string;
};

export type BlogPostPublic = BlogListItem & {
  rawExcerpt: string | null;
  updatedAt: string;
  seoTitle: string | null;
  seoDescription: string | null;
  seoKeywords: string[];
  canonicalUrl: string | null;
  ogImage: string | null;
  noindex: boolean;
};

const listSelect = {
  id: true, title: true, slug: true, publishedAt: true, excerpt: true, body: true, featuredImage: true,
  featuredImageAlt: true, authorName: true, category: true, tags: true, readingMinutes: true,
} as const;

type ListRow = {
  id: string; title: string; slug: string; publishedAt: Date | null; excerpt: string | null; body: string;
  featuredImage: string | null; featuredImageAlt: string | null; authorName: string | null;
  category: string | null; tags: string[]; readingMinutes: number;
};

function toItem(r: ListRow): BlogListItem {
  return {
    id: r.id, title: r.title, slug: r.slug, publishedAt: r.publishedAt!.toISOString(),
    excerpt: r.excerpt?.trim() || autoExcerpt(r.body, 180),
    featuredImage: r.featuredImage, featuredImageAlt: r.featuredImageAlt, authorName: r.authorName,
    category: r.category, tags: r.tags, readingMinutes: r.readingMinutes, body: autoExcerpt(r.body, 600),
  };
}

export async function getPublishedPosts(opts: { category?: string; tag?: string; limit?: number; indexableOnly?: boolean } = {}): Promise<BlogListItem[]> {
  "use cache";
  cacheTag("blog");
  cacheLife("minutes");
  const rows = await db.blogPost.findMany({
    where: {
      ...publicWhere(new Date()),
      ...(opts.indexableOnly ? { noindex: false } : {}),
      ...(opts.category ? { category: { equals: opts.category, mode: "insensitive" as const } } : {}),
      ...(opts.tag ? { tags: { has: opts.tag } } : {}),
    },
    orderBy: { publishedAt: "desc" },
    take: Math.min(opts.limit ?? 200, 200),
    select: listSelect,
  });
  return rows.map(toItem);
}

/** Full post; `body` is the complete markdown source (list items carry a short preview instead). */
export async function getPublishedPost(slug: string): Promise<BlogPostPublic | null> {
  "use cache";
  cacheTag("blog", `blog:${slug}`);
  cacheLife("minutes");
  const r = await db.blogPost.findFirst({
    where: { slug, ...publicWhere(new Date()) },
    select: { ...listSelect, updatedAt: true, seoTitle: true, seoDescription: true, seoKeywords: true, canonicalUrl: true, ogImage: true, noindex: true },
  });
  if (!r) return null;
  return {
    ...toItem(r),
    body: r.body,
    rawExcerpt: r.excerpt,
    updatedAt: r.updatedAt.toISOString(),
    seoTitle: r.seoTitle, seoDescription: r.seoDescription, seoKeywords: r.seoKeywords,
    canonicalUrl: r.canonicalUrl, ogImage: r.ogImage, noindex: r.noindex,
  };
}

function countMap(rows: { category: string | null; tags: string[] }[]) {
  const cats = new Map<string, number>();
  const tags = new Map<string, number>();
  for (const r of rows) {
    if (r.category) cats.set(r.category, (cats.get(r.category) ?? 0) + 1);
    for (const t of r.tags) tags.set(t, (tags.get(t) ?? 0) + 1);
  }
  const sort = (m: Map<string, number>) => [...m].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  return { categories: sort(cats), tags: sort(tags) };
}

/** Categories and tags (with counts) across publicly visible posts. */
export async function getBlogTaxonomy() {
  "use cache";
  cacheTag("blog");
  cacheLife("minutes");
  const rows = await db.blogPost.findMany({ where: publicWhere(new Date()), select: { category: true, tags: true }, take: 2000 });
  return countMap(rows);
}

/** Related posts: same category and shared tags rank highest. */
export async function getRelatedPosts(slug: string, category: string | null, tags: string[], n = 3): Promise<BlogListItem[]> {
  "use cache";
  cacheTag("blog", `blog:${slug}`);
  cacheLife("minutes");
  const or = [...(category ? [{ category }] : []), ...(tags.length ? [{ tags: { hasSome: tags } }] : [])];
  const rows = await db.blogPost.findMany({
    where: { ...publicWhere(new Date()), slug: { not: slug }, ...(or.length ? { OR: or } : {}) },
    orderBy: { publishedAt: "desc" },
    take: 30,
    select: listSelect,
  });
  const score = (r: ListRow) => (category && r.category === category ? 2 : 0) + r.tags.filter((t) => tags.includes(t)).length;
  return rows
    .sort((a, b) => score(b) - score(a) || b.publishedAt!.getTime() - a.publishedAt!.getTime())
    .slice(0, n)
    .map(toItem);
}

export async function getAdjacentPosts(slug: string, publishedAtIso: string) {
  "use cache";
  cacheTag("blog", `blog:${slug}`);
  cacheLife("minutes");
  const at = new Date(publishedAtIso);
  const now = new Date();
  const base = publicWhere(now);
  const [prev, next] = await Promise.all([
    db.blogPost.findFirst({ where: { ...base, slug: { not: slug }, publishedAt: { not: null, lt: at } }, orderBy: { publishedAt: "desc" }, select: { title: true, slug: true } }),
    db.blogPost.findFirst({ where: { ...base, slug: { not: slug }, publishedAt: { gt: at, lte: now } }, orderBy: { publishedAt: "asc" }, select: { title: true, slug: true } }),
  ]);
  return { prev, next };
}

/** Slugs + dates for the sitemap. */
export async function getPublicPostSlugs(): Promise<{ slug: string; updatedAt: Date }[]> {
  "use cache";
  cacheTag("blog");
  cacheLife("minutes");
  return db.blogPost.findMany({ where: { ...publicWhere(new Date()), noindex: false }, select: { slug: true, updatedAt: true }, take: 5000 });
}
