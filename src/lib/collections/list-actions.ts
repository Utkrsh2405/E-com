"use server";

import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { audit, requirePermission } from "@/lib/guard";
import { limitBy } from "@/lib/rate-limit";
import { bustCollections } from "./bust";
import { parseMeta } from "./rules";

const ids = z.array(z.string().min(1).max(64)).min(1).max(200);
const op = z.enum(["delete", "publish", "unpublish", "duplicate"]);

export type BulkCollectionResult = { ok: true; message: string; affected: number } | { ok: false; error: string };

async function uniqueSlug(base: string): Promise<string> {
  const root = `${base.replace(/-copy(-\d+)?$/, "").slice(0, 180)}-copy`;
  for (let i = 1; i < 200; i++) {
    const s = i === 1 ? root : `${root}-${i}`;
    if (!(await db.collection.findUnique({ where: { slug: s }, select: { id: true } }))) return s;
  }
  return `${root}-${Date.now().toString(36)}`;
}

/** Copy a collection (draft, with its products or rules). Returns the new id. */
async function duplicateCollectionById(id: string): Promise<{ id: string; slug: string } | null> {
  const c = await db.collection.findUnique({
    where: { id },
    include: { products: { orderBy: { sortOrder: "asc" }, select: { productId: true, sortOrder: true } }, seoMeta: true },
  });
  if (!c) return null;
  const slug = await uniqueSlug(c.slug);
  const meta = parseMeta(c.rules);
  const rules = { ...(c.rules && typeof c.rules === "object" && !Array.isArray(c.rules) ? (c.rules as Record<string, unknown>) : {}), meta: { ...meta, status: "draft" } };
  const created = await db.collection.create({
    data: {
      title: `${c.title} (copy)`.slice(0, 200),
      slug,
      type: c.type,
      templateId: c.templateId,
      rules: rules as Prisma.InputJsonObject,
      products: { create: c.products.map((p) => ({ productId: p.productId, sortOrder: p.sortOrder })) },
      ...(c.seoMeta ? { seoMeta: { create: { title: c.seoMeta.title, description: c.seoMeta.description } } } : {}),
    },
    select: { id: true, slug: true },
  });
  return created;
}

export async function bulkCollectionAction(idsInput: string[], opInput: z.infer<typeof op>): Promise<BulkCollectionResult> {
  const user = await requirePermission("collections:write");
  if (!(await limitBy("collection-bulk", user.id, 20, 60))) return { ok: false, error: "Too many bulk actions; wait a moment" };
  const i = ids.safeParse(idsInput);
  const o = op.safeParse(opInput);
  if (!i.success || !o.success) return { ok: false, error: "Invalid request" };
  const rows = await db.collection.findMany({ where: { id: { in: i.data } }, select: { id: true, slug: true, rules: true } });
  if (!rows.length) return { ok: false, error: "Nothing selected" };
  let affected = 0;
  const slugs = rows.map((r) => r.slug);

  try {
    if (o.data === "delete") {
      affected = (await db.collection.deleteMany({ where: { id: { in: rows.map((r) => r.id) } } })).count;
    } else if (o.data === "duplicate") {
      if (rows.length > 25) return { ok: false, error: "Duplicate up to 25 collections at a time" };
      for (const r of rows) {
        const d = await duplicateCollectionById(r.id);
        if (d) {
          affected++;
          slugs.push(d.slug);
        }
      }
    } else {
      const status = o.data === "publish" ? "published" : "draft";
      await db.$transaction(async (tx) => {
        for (const r of rows) {
          const base = r.rules && typeof r.rules === "object" && !Array.isArray(r.rules) ? (r.rules as Record<string, unknown>) : {};
          const meta = { ...parseMeta(r.rules), status };
          await tx.collection.update({ where: { id: r.id }, data: { rules: { ...base, meta } as Prisma.InputJsonObject } });
          affected++;
        }
      });
    }
  } catch (e) {
    console.error("bulkCollectionAction failed", (e as Error)?.message);
    return { ok: false, error: "Action failed" };
  }
  await audit(user.id, `collection.bulk.${o.data}`, undefined, { count: rows.length, affected });
  bustCollections(...slugs);
  return { ok: true, affected, message: `${affected} collection${affected === 1 ? "" : "s"} ${o.data === "delete" ? "deleted" : o.data === "duplicate" ? "duplicated" : o.data === "publish" ? "published" : "unpublished"}` };
}

export async function duplicateCollection(idRaw: string): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const user = await requirePermission("collections:write");
  const id = z.string().min(1).max(64).safeParse(idRaw);
  if (!id.success) return { ok: false, error: "Invalid id" };
  const d = await duplicateCollectionById(id.data);
  if (!d) return { ok: false, error: "Collection not found" };
  await audit(user.id, "collection.duplicate", { type: "Collection", id: d.id }, { from: id.data });
  bustCollections(d.slug);
  return { ok: true, id: d.id };
}
