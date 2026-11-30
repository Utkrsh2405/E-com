"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit, requirePermission } from "@/lib/guard";
import { limitBy } from "@/lib/rate-limit";
import { productSchema, slugify, type FormState } from "./schema";
import { normalizeProduct } from "./save-normalize";
import { bustProductCaches, persistProduct, SaveError, uniqueSlug } from "./save-core";
import { duplicateProductById } from "./duplicate-core";

const MAX_PAYLOAD = 600_000;

export async function saveProduct(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requirePermission("products:write");
  if (!(await limitBy("product-save", user.id, 60, 60))) return { error: "Too many saves; wait a moment and retry" };

  const raw = String(formData.get("payload") ?? "");
  if (raw.length > MAX_PAYLOAD) return { error: "Product payload is too large" };
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return { error: "Malformed product payload" };
  }
  const parsed = productSchema.safeParse(json);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[i.path.join(".")] ??= i.message;
    return { error: "Please fix the highlighted fields", fieldErrors };
  }
  const d = parsed.data;

  const markets = await db.market.findMany({ where: { isActive: true }, select: { id: true } });
  const activeMarketIds = markets.map((m) => m.id);
  const norm = normalizeProduct(d, new Set(activeMarketIds));
  if (!norm.ok) return { error: norm.error, fieldErrors: norm.fieldErrors };
  const n = norm.data;

  const existing = d.id
    ? await db.product.findUnique({
        where: { id: d.id },
        select: { id: true, slug: true, seoMetaId: true, publishedAt: true, variants: { select: { id: true } } },
      })
    : null;
  if (d.id && !existing) return { error: "Product not found" };

  // Referenced rows must exist (never trust client ids).
  const mediaIds = d.media.map((m) => m.mediaId);
  const [mediaRows, colCount] = await Promise.all([
    mediaIds.length ? db.mediaAsset.findMany({ where: { id: { in: mediaIds }, mimeType: { startsWith: "image/" } }, select: { id: true, altText: true } }) : [],
    d.collectionIds.length ? db.collection.count({ where: { id: { in: d.collectionIds } } }) : 0,
  ]);
  if (mediaRows.length !== new Set(mediaIds).size) return { error: "One or more images no longer exist; remove them and retry" };
  if (colCount !== new Set(d.collectionIds).size) return { error: "One or more collections no longer exist" };
  const currentAlt = new Map(mediaRows.map((m) => [m.id, m.altText]));

  if (d.pid) {
    const pidClash = await db.product.findFirst({ where: { pid: d.pid, ...(d.id ? { id: { not: d.id } } : {}) }, select: { id: true } });
    if (pidClash) return { error: `PID "${d.pid}" is already used by another product`, fieldErrors: { pid: "Already in use" } };
  }
  const skus = n.variants.map((v) => v.sku);
  const clash = await db.productVariant.findFirst({
    where: { sku: { in: skus, mode: "insensitive" }, ...(d.id ? { productId: { not: d.id } } : {}) },
    select: { sku: true },
  });
  if (clash) return { error: `SKU "${clash.sku}" is already used by another product` };

  const slug = await uniqueSlug(slugify(d.slug || d.title), d.id);

  let id: string;
  try {
    id = await persistProduct({ d, n, slug, existing, userId: user.id, activeMarketIds, currentAlt });
  } catch (e) {
    if (e instanceof SaveError) return { error: e.message };
    const code = (e as { code?: string } | null)?.code;
    if (code === "P2002") return { error: "Slug, SKU or PID was just taken by another save; please retry" };
    console.error("saveProduct failed", (e as Error)?.message);
    return { error: "Save failed" };
  }
  await audit(user.id, existing ? "product.update" : "product.create", { type: "Product", id }, {
    slug, status: d.status, variants: n.variants.length, media: d.media.length,
  });
  bustProductCaches([slug, existing?.slug], true);
  redirect(`/admin/products/${id}?saved=1`);
}

/** Delete = archive (soft). */
export async function archiveProduct(formData: FormData): Promise<void> {
  const user = await requirePermission("products:write");
  const id = z.string().min(1).max(64).parse(formData.get("id"));
  const p = await db.product.update({ where: { id }, data: { status: "ARCHIVED" }, select: { slug: true } });
  await audit(user.id, "product.archive", { type: "Product", id }, { slug: p.slug });
  bustProductCaches([p.slug]);
}

/** Permanent delete; refused when any variant has orders (archive instead). */
export async function deleteProduct(formData: FormData): Promise<void> {
  const user = await requirePermission("products:write");
  const id = z.string().min(1).max(64).parse(formData.get("id"));
  const p = await db.product.findUnique({ where: { id }, select: { slug: true, variants: { select: { id: true } } } });
  if (!p) redirect("/admin/products");
  const used = await db.orderItem.count({ where: { variantId: { in: p.variants.map((v) => v.id) } } });
  if (used) redirect(`/admin/products/${id}?error=has-orders`);
  await db.product.delete({ where: { id } });
  await audit(user.id, "product.delete", { type: "Product", id }, { slug: p.slug });
  bustProductCaches([p.slug], true);
  redirect("/admin/products");
}

export async function duplicateProduct(formData: FormData): Promise<void> {
  const user = await requirePermission("products:write");
  const id = z.string().min(1).max(64).parse(formData.get("id"));
  const copy = await duplicateProductById(id);
  if (!copy) redirect("/admin/products");
  await audit(user.id, "product.duplicate", { type: "Product", id: copy.id }, { from: id });
  bustProductCaches([copy.slug]);
  redirect(`/admin/products/${copy.id}`);
}
