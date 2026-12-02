"use server";

import { redirect } from "next/navigation";
import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit, requirePermission } from "@/lib/guard";
import { BLOG_STATUSES, blogPostSchema, bulkIdsSchema, slugify, type FormState } from "./schema";
import { readingMinutes } from "./seo";
import { resolvePublishedAt } from "./visibility";
import { suggestSlug } from "./queries";

export type BlogFormState =
  | (NonNullable<FormState> & { id?: string; slug?: string; slugSuggestion?: string })
  | undefined;

function bust(...slugs: (string | undefined)[]) {
  revalidateTag("blog", "max");
  for (const s of new Set(slugs)) if (s) revalidateTag(`blog:${s}`, "max");
  revalidatePath("/admin/blog");
  revalidatePath("/blog");
  revalidatePath("/sitemap.xml");
}

const text = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" ? v : undefined;
};
/** Lists can arrive as one comma/newline string or as repeated fields. */
const listField = (fd: FormData, k: string) => {
  const all = fd.getAll(k).filter((v): v is string => typeof v === "string");
  return all.length > 1 ? all : (all[0] ?? "");
};

/**
 * Create or update a post. The form posts `status` (DRAFT | SCHEDULED | PUBLISHED) and, for scheduling,
 * `publishAt` as an ISO-8601 instant (convert datetime-local to ISO on the client so the timezone is right).
 * `intent=close` redirects to the list after saving; otherwise the result carries { ok, id, slug }.
 */
export async function saveBlogPost(_prev: BlogFormState, formData: FormData): Promise<BlogFormState> {
  const user = await requirePermission("pages:write");
  const rawStatus = text(formData, "status");
  const parsed = blogPostSchema.safeParse({
    id: formData.get("id") || undefined,
    title: formData.get("title") ?? "",
    slug: formData.get("slug") ?? "",
    body: formData.get("body") ?? "",
    excerpt: text(formData, "excerpt"),
    featuredImage: text(formData, "featuredImage"),
    featuredImageAlt: text(formData, "featuredImageAlt"),
    authorName: text(formData, "authorName"),
    category: text(formData, "category"),
    tags: listField(formData, "tags"),
    status: rawStatus ?? (formData.get("published") === "on" ? "PUBLISHED" : "DRAFT"),
    publishAt: text(formData, "publishAt"),
    seoTitle: text(formData, "seoTitle"),
    seoDescription: text(formData, "seoDescription"),
    seoKeywords: listField(formData, "seoKeywords"),
    canonicalUrl: text(formData, "canonicalUrl"),
    ogImage: text(formData, "ogImage"),
    noindex: formData.get("noindex") === "on" || formData.get("noindex") === "true",
  });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[i.path.join(".")] ??= i.message;
    return { error: "Please fix the highlighted fields", fieldErrors };
  }
  const d = parsed.data;
  const explicit = slugify(d.slug);
  const base = explicit || slugify(d.title);
  if (!base) return { error: "Slug is empty", fieldErrors: { slug: "Could not derive a slug" } };

  const existing = d.id
    ? await db.blogPost.findUnique({ where: { id: d.id }, select: { id: true, slug: true, publishedAt: true } })
    : null;
  if (d.id && !existing) return { error: "Post not found" };

  const slug = await suggestSlug(base, existing?.id);
  if (explicit && slug !== explicit) {
    return { error: "That URL slug is already used", fieldErrors: { slug: `Already in use. Try "${slug}"` }, slugSuggestion: slug };
  }

  const publishedAt = resolvePublishedAt(d.status, d.publishAt, existing?.publishedAt ?? null);
  const data = {
    title: d.title,
    slug,
    body: d.body,
    excerpt: d.excerpt,
    featuredImage: d.featuredImage,
    featuredImageAlt: d.featuredImage ? d.featuredImageAlt : null,
    authorName: d.authorName,
    category: d.category,
    tags: d.tags,
    status: d.status,
    publishedAt,
    seoTitle: d.seoTitle,
    seoDescription: d.seoDescription,
    seoKeywords: d.seoKeywords,
    canonicalUrl: d.canonicalUrl,
    ogImage: d.ogImage,
    noindex: d.noindex,
    readingMinutes: readingMinutes(d.body),
  };

  let id: string;
  try {
    if (existing) {
      await db.blogPost.update({ where: { id: existing.id }, data });
      id = existing.id;
    } else {
      id = (await db.blogPost.create({ data, select: { id: true } })).id;
    }
  } catch (e) {
    if ((e as { code?: string } | null)?.code === "P2002") return { error: "Slug was just taken; please retry" };
    console.error("saveBlogPost failed", e);
    return { error: "Save failed" };
  }
  await audit(user.id, existing ? "blog.update" : "blog.create", { type: "BlogPost", id }, { slug, status: d.status });
  bust(slug, existing?.slug);
  if (text(formData, "intent") === "close") redirect("/admin/blog");
  return { ok: true, id, slug };
}

const idSchema = z.string().min(1).max(64);

/** Legacy single publish toggle (publish now / revert to draft). */
export async function setBlogPublished(formData: FormData): Promise<void> {
  const user = await requirePermission("pages:write");
  const id = idSchema.parse(formData.get("id"));
  const publish = formData.get("publish") === "1";
  const cur = await db.blogPost.findUnique({ where: { id }, select: { slug: true, publishedAt: true } });
  if (!cur) return;
  const status = publish ? "PUBLISHED" : "DRAFT";
  await db.blogPost.update({ where: { id }, data: { status, publishedAt: resolvePublishedAt(status, undefined, cur.publishedAt) } });
  await audit(user.id, publish ? "blog.publish" : "blog.unpublish", { type: "BlogPost", id }, { slug: cur.slug });
  bust(cur.slug);
}

export async function deleteBlogPost(formData: FormData): Promise<void> {
  const user = await requirePermission("pages:write");
  const id = idSchema.parse(formData.get("id"));
  const cur = await db.blogPost.findUnique({ where: { id }, select: { slug: true } });
  if (!cur) return;
  await db.blogPost.delete({ where: { id } });
  await audit(user.id, "blog.delete", { type: "BlogPost", id }, { slug: cur.slug });
  bust(cur.slug);
}

/** Copy a post as a new draft ("Title (copy)") and open it in the editor. */
export async function duplicateBlogPost(formData: FormData): Promise<void> {
  const user = await requirePermission("pages:write");
  const id = idSchema.parse(formData.get("id"));
  const src = await db.blogPost.findUnique({ where: { id } });
  if (!src) return;
  const { id: _id, createdAt: _c, updatedAt: _u, ...rest } = src;
  void _id; void _c; void _u;
  let slug = "";
  let copy: { id: string } | null = null;
  for (let attempt = 0; attempt < 5 && !copy; attempt++) {
    slug = await suggestSlug(`${src.slug}-copy`.slice(0, 100));
    try {
      copy = await db.blogPost.create({
        data: { ...rest, title: `${src.title} (copy)`.slice(0, 200), slug, status: "DRAFT", publishedAt: null },
        select: { id: true },
      });
    } catch (e) {
      if ((e as { code?: string } | null)?.code !== "P2002") throw e;
    }
  }
  if (!copy) return;
  await audit(user.id, "blog.duplicate", { type: "BlogPost", id: copy.id }, { from: src.slug, slug });
  bust(slug);
  redirect(`/admin/blog/${copy.id}`);
}

function idsFrom(formData: FormData) {
  return bulkIdsSchema.parse(formData.getAll("ids").filter((v): v is string => typeof v === "string"));
}

/** Bulk status change: `status` = DRAFT | PUBLISHED. Publishing keeps an existing past publish date, else uses now. */
export async function bulkSetBlogStatus(formData: FormData): Promise<void> {
  const user = await requirePermission("pages:write");
  const ids = idsFrom(formData);
  const status = z.enum(BLOG_STATUSES).exclude(["SCHEDULED"]).parse(formData.get("status"));
  const rows = await db.blogPost.findMany({ where: { id: { in: ids } }, select: { id: true, slug: true, publishedAt: true } });
  const now = new Date();
  await db.$transaction(
    rows.map((r) =>
      db.blogPost.update({ where: { id: r.id }, data: { status, publishedAt: resolvePublishedAt(status, undefined, r.publishedAt, now) } }),
    ),
  );
  await audit(user.id, "blog.bulk-status", { type: "BlogPost", id: "bulk" }, { status, count: rows.length });
  bust(...rows.map((r) => r.slug));
}

export async function bulkDeleteBlogPosts(formData: FormData): Promise<void> {
  const user = await requirePermission("pages:write");
  const ids = idsFrom(formData);
  const rows = await db.blogPost.findMany({ where: { id: { in: ids } }, select: { slug: true } });
  await db.blogPost.deleteMany({ where: { id: { in: ids } } });
  await audit(user.id, "blog.bulk-delete", { type: "BlogPost", id: "bulk" }, { count: rows.length });
  bust(...rows.map((r) => r.slug));
}

/** Slug availability check for the editor (debounced client-side). */
export async function checkBlogSlug(slugInput: string, excludeId?: string): Promise<{ slug: string; available: boolean; suggestion: string }> {
  await requirePermission("pages:write");
  const slug = slugify(String(slugInput).slice(0, 200));
  if (!slug) return { slug: "", available: false, suggestion: "" };
  const suggestion = await suggestSlug(slug, excludeId ? idSchema.parse(excludeId) : undefined);
  return { slug, available: suggestion === slug, suggestion };
}
