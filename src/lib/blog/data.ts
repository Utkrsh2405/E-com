import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/lib/db";

export type BlogListItem = { id: string; title: string; slug: string; publishedAt: string; body: string };
export type BlogPostPublic = BlogListItem;

export async function getPublishedPosts(): Promise<BlogListItem[]> {
  "use cache";
  cacheTag("blog");
  cacheLife("minutes");
  const rows = await db.blogPost.findMany({
    where: { publishedAt: { not: null, lte: new Date() } },
    orderBy: { publishedAt: "desc" },
    take: 200,
    select: { id: true, title: true, slug: true, publishedAt: true, body: true },
  });
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    slug: r.slug,
    publishedAt: r.publishedAt!.toISOString(),
    body: r.body.slice(0, 600),
  }));
}

export async function getPublishedPost(slug: string): Promise<BlogPostPublic | null> {
  "use cache";
  cacheTag("blog", `blog:${slug}`);
  cacheLife("minutes");
  const r = await db.blogPost.findFirst({
    where: { slug, publishedAt: { not: null, lte: new Date() } },
    select: { id: true, title: true, slug: true, publishedAt: true, body: true },
  });
  if (!r) return null;
  return { ...r, publishedAt: r.publishedAt!.toISOString() };
}
