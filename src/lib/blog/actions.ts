"use server";

import { redirect } from "next/navigation";
import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit, requirePermission } from "@/lib/guard";
import { blogPostSchema, slugify, type FormState } from "./schema";

async function uniqueSlug(base: string, excludeId?: string) {
  let slug = base;
  for (let i = 2; i < 1000; i++) {
    const hit = await db.blogPost.findUnique({ where: { slug }, select: { id: true } });
    if (!hit || hit.id === excludeId) return slug;
    slug = `${base}-${i}`;
  }
  return `${base}-${Date.now()}`;
}

function bust(...slugs: (string | undefined)[]) {
  revalidateTag("blog", "max");
  for (const s of new Set(slugs)) if (s) revalidateTag(`blog:${s}`, "max");
  revalidatePath("/admin/blog");
  revalidatePath("/blog");
}

export async function saveBlogPost(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requirePermission("pages:write");
  const parsed = blogPostSchema.safeParse({
    id: formData.get("id") || undefined,
    title: formData.get("title"),
    slug: formData.get("slug") ?? "",
    body: formData.get("body") ?? "",
    published: formData.get("published") === "on",
  });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[i.path.join(".")] ??= i.message;
    return { error: "Please fix the highlighted fields", fieldErrors };
  }
  const d = parsed.data;
  const base = slugify(d.slug || d.title);
  if (!base) return { error: "Slug is empty", fieldErrors: { slug: "Could not derive a slug" } };

  const existing = d.id
    ? await db.blogPost.findUnique({ where: { id: d.id }, select: { id: true, slug: true, publishedAt: true } })
    : null;
  if (d.id && !existing) return { error: "Post not found" };

  const slug = await uniqueSlug(base, d.id);
  // Keep the original publish date when staying published; set it on first publish; null = draft.
  const publishedAt = d.published ? (existing?.publishedAt ?? new Date()) : null;

  let id: string;
  try {
    if (existing) {
      await db.blogPost.update({ where: { id: existing.id }, data: { title: d.title, slug, body: d.body, publishedAt } });
      id = existing.id;
    } else {
      id = (await db.blogPost.create({ data: { title: d.title, slug, body: d.body, publishedAt }, select: { id: true } })).id;
    }
  } catch (e) {
    if ((e as { code?: string } | null)?.code === "P2002") return { error: "Slug was just taken; please retry" };
    console.error("saveBlogPost failed", e);
    return { error: "Save failed" };
  }
  await audit(user.id, existing ? "blog.update" : "blog.create", { type: "BlogPost", id }, { slug, published: d.published });
  bust(slug, existing?.slug);
  redirect("/admin/blog");
}

export async function setBlogPublished(formData: FormData): Promise<void> {
  const user = await requirePermission("pages:write");
  const id = z.string().min(1).max(64).parse(formData.get("id"));
  const publish = formData.get("publish") === "1";
  const cur = await db.blogPost.findUnique({ where: { id }, select: { slug: true, publishedAt: true } });
  if (!cur) return;
  await db.blogPost.update({ where: { id }, data: { publishedAt: publish ? (cur.publishedAt ?? new Date()) : null } });
  await audit(user.id, publish ? "blog.publish" : "blog.unpublish", { type: "BlogPost", id }, { slug: cur.slug });
  bust(cur.slug);
}

export async function deleteBlogPost(formData: FormData): Promise<void> {
  const user = await requirePermission("pages:write");
  const id = z.string().min(1).max(64).parse(formData.get("id"));
  const cur = await db.blogPost.findUnique({ where: { id }, select: { slug: true } });
  if (!cur) return;
  await db.blogPost.delete({ where: { id } });
  await audit(user.id, "blog.delete", { type: "BlogPost", id }, { slug: cur.slug });
  bust(cur.slug);
}
