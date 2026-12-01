"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { audit, requirePermission } from "@/lib/guard";
import { bustCollections } from "./bust";
import { parseCollectionForm, type CollectionInput } from "./schema";

export type FormState =
  | { error?: string; fieldErrors?: Record<string, string>; saved?: number }
  | undefined;

const idSchema = z.string().min(1).max(64);

function isUniqueViolation(e: unknown) {
  return typeof e === "object" && e !== null && (e as { code?: string }).code === "P2002";
}

async function validProductIds(ids: string[]) {
  if (!ids.length) return [];
  const found = await db.product.findMany({ where: { id: { in: ids } }, select: { id: true } });
  const ok = new Set(found.map((p) => p.id));
  return ids.filter((id) => ok.has(id));
}

/** Keep the storefront-facing SeoMeta row (read by shop data) in sync with meta.seo. */
async function syncSeo(tx: Prisma.TransactionClient, collectionId: string, seo: { title: string; description: string }) {
  const c = await tx.collection.findUnique({ where: { id: collectionId }, select: { seoMetaId: true } });
  const data = { title: seo.title || null, description: seo.description || null };
  if (c?.seoMetaId) {
    await tx.seoMeta.update({ where: { id: c.seoMetaId }, data });
  } else if (data.title || data.description) {
    const m = await tx.seoMeta.create({ data });
    await tx.collection.update({ where: { id: collectionId }, data: { seoMetaId: m.id } });
  }
}

function toFormState(issues: Record<string, string>): FormState {
  return { error: "Please fix the highlighted fields", fieldErrors: issues };
}

export async function createCollection(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await requirePermission("collections:write");
  const p = parseCollectionForm(fd);
  if (!p.ok) return toFormState(p.issues);
  const d: CollectionInput = p.data;
  let id: string;
  try {
    const ids = await validProductIds(d.productIds);
    id = await db.$transaction(async (tx) => {
      const c = await tx.collection.create({
        data: {
          title: d.title,
          slug: d.slug,
          type: d.type,
          templateId: d.templateId,
          rules: d.rules as Prisma.InputJsonObject,
          products: { create: ids.map((productId, sortOrder) => ({ productId, sortOrder })) },
        },
      });
      await syncSeo(tx, c.id, d.meta.seo);
      return c.id;
    });
    await audit(user.id, "collection.create", { type: "Collection", id }, { slug: d.slug, type: d.type, products: ids.length });
  } catch (e) {
    if (isUniqueViolation(e)) return { error: "Slug already in use", fieldErrors: { slug: "Slug already in use" } };
    throw e;
  }
  bustCollections(d.slug);
  redirect(`/admin/collections/${id}`);
}

export async function updateCollection(idRaw: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const user = await requirePermission("collections:write");
  const id = idSchema.parse(idRaw);
  const p = parseCollectionForm(fd);
  if (!p.ok) return toFormState(p.issues);
  const d: CollectionInput = p.data;
  const existing = await db.collection.findUnique({ where: { id }, select: { slug: true } });
  if (!existing) return { error: "Collection not found" };
  try {
    const ids = await validProductIds(d.productIds);
    await db.$transaction(
      async (tx) => {
        await tx.collection.update({
          where: { id },
          data: { title: d.title, slug: d.slug, type: d.type, templateId: d.templateId, rules: d.rules as Prisma.InputJsonObject },
        });
        await syncSeo(tx, id, d.meta.seo);
        await tx.productCollection.deleteMany({ where: { collectionId: id } });
        if (ids.length) await tx.productCollection.createMany({ data: ids.map((productId, sortOrder) => ({ collectionId: id, productId, sortOrder })) });
      },
      { timeout: 30_000 },
    );
    await audit(user.id, "collection.update", { type: "Collection", id }, { slug: d.slug, type: d.type, products: ids.length, status: d.meta.status });
  } catch (e) {
    if (isUniqueViolation(e)) return { error: "Slug already in use", fieldErrors: { slug: "Slug already in use" } };
    throw e;
  }
  bustCollections(existing.slug, d.slug);
  revalidatePath(`/admin/collections/${id}`);
  return { saved: Date.now() };
}

export async function deleteCollection(idRaw: string) {
  const user = await requirePermission("collections:write");
  const id = idSchema.parse(idRaw);
  const existing = await db.collection.findUnique({ where: { id }, select: { slug: true } });
  if (!existing) redirect("/admin/collections");
  await db.collection.delete({ where: { id } });
  await audit(user.id, "collection.delete", { type: "Collection", id }, { slug: existing.slug });
  bustCollections(existing.slug);
  redirect("/admin/collections");
}
