import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import type { BlogStatusValue } from "./schema";

export const ADMIN_SORTS = ["newest", "oldest", "title", "updated", "published"] as const;
export type AdminSort = (typeof ADMIN_SORTS)[number];
export type AdminStatusFilter = "ALL" | BlogStatusValue;

export type AdminListParams = {
  q?: string;
  status?: AdminStatusFilter;
  category?: string;
  sort?: AdminSort;
  page?: number;
  pageSize?: number;
};

const orderFor = (s: AdminSort): Prisma.BlogPostOrderByWithRelationInput =>
  s === "oldest"
    ? { createdAt: "asc" }
    : s === "title"
      ? { title: "asc" }
      : s === "updated"
        ? { updatedAt: "desc" }
        : s === "published"
          ? { publishedAt: { sort: "desc", nulls: "last" } }
          : { createdAt: "desc" };

/** Effective-status filter: a SCHEDULED post whose time has passed counts as PUBLISHED. */
function statusWhere(status: AdminStatusFilter | undefined, now: Date): Prisma.BlogPostWhereInput {
  if (!status || status === "ALL") return {};
  if (status === "DRAFT") return { status: "DRAFT" };
  if (status === "SCHEDULED") return { status: "SCHEDULED", publishedAt: { gt: now } };
  return { OR: [{ status: "PUBLISHED" }, { status: "SCHEDULED", publishedAt: { lte: now } }] };
}

export async function listPosts(params: AdminListParams = {}) {
  const now = new Date();
  const pageSize = Math.min(Math.max(params.pageSize ?? 20, 5), 100);
  const q = params.q?.trim().slice(0, 100);
  const where: Prisma.BlogPostWhereInput = {
    AND: [
      statusWhere(params.status, now),
      ...(params.category ? [{ category: params.category }] : []),
      ...(q
        ? [
            {
              OR: [
                { title: { contains: q, mode: "insensitive" as const } },
                { slug: { contains: q, mode: "insensitive" as const } },
                { category: { contains: q, mode: "insensitive" as const } },
                { tags: { has: q } },
              ],
            },
          ]
        : []),
    ],
  };
  const total = await db.blogPost.count({ where });
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(params.page ?? 1, 1), pageCount);
  const rows = await db.blogPost.findMany({
    where,
    orderBy: orderFor(params.sort ?? "newest"),
    skip: (page - 1) * pageSize,
    take: pageSize,
    select: {
      id: true, title: true, slug: true, status: true, publishedAt: true, createdAt: true, updatedAt: true,
      featuredImage: true, category: true, tags: true, authorName: true, readingMinutes: true, noindex: true,
      seoTitle: true, seoDescription: true, seoKeywords: true, excerpt: true,
    },
  });
  return { rows, total, page, pageCount, pageSize };
}

/** Counts per effective status for the filter tabs. */
export async function statusCounts(): Promise<Record<AdminStatusFilter, number>> {
  const now = new Date();
  const [all, draft, scheduled] = await Promise.all([
    db.blogPost.count(),
    db.blogPost.count({ where: { status: "DRAFT" } }),
    db.blogPost.count({ where: statusWhere("SCHEDULED", now) }),
  ]);
  return { ALL: all, DRAFT: draft, SCHEDULED: scheduled, PUBLISHED: all - draft - scheduled };
}

export async function getPost(id: string) {
  return db.blogPost.findUnique({ where: { id } });
}

/** Distinct categories and tags with counts across all posts (for pickers and filters). */
export async function listTaxonomy() {
  const rows = await db.blogPost.findMany({ select: { category: true, tags: true }, take: 5000 });
  const cats = new Map<string, number>();
  const tags = new Map<string, number>();
  for (const r of rows) {
    if (r.category) cats.set(r.category, (cats.get(r.category) ?? 0) + 1);
    for (const t of r.tags) tags.set(t, (tags.get(t) ?? 0) + 1);
  }
  const sort = (m: Map<string, number>) =>
    [...m].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  return { categories: sort(cats), tags: sort(tags) };
}

export async function slugExists(slug: string, excludeId?: string): Promise<boolean> {
  const hit = await db.blogPost.findUnique({ where: { slug }, select: { id: true } });
  return !!hit && hit.id !== excludeId;
}

/** First free slug of base, base-2, base-3, ... */
export async function suggestSlug(base: string, excludeId?: string): Promise<string> {
  let slug = base;
  for (let i = 2; i < 1000; i++) {
    if (!(await slugExists(slug, excludeId))) return slug;
    slug = `${base}-${i}`;
  }
  return `${base}-${Date.now()}`;
}
