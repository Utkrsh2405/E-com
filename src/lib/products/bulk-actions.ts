"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { audit, requirePermission } from "@/lib/guard";
import { limitBy } from "@/lib/rate-limit";
import { filtersSchema } from "./list-params";
import { resolveSelection } from "./queries";
import { bustProductCaches } from "./save-core";
import { duplicateProductById } from "./duplicate-core";
import { rupeesToPaise } from "./schema";
import { addTags, normalizeTags, removeTags } from "./tags";

const CAP = 500;
const id = z.string().min(1).max(64);

const selection = z
  .object({ ids: z.array(id).max(CAP * 2).optional(), filter: filtersSchema.optional() })
  .refine((s) => !!s.ids !== !!s.filter, "Provide ids or a filter");

const op = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("status"), status: z.enum(["DRAFT", "ACTIVE", "ARCHIVED"]) }),
  z.object({ kind: z.literal("addTags"), tags: z.array(z.string().max(120)).min(1).max(20) }),
  z.object({ kind: z.literal("removeTags"), tags: z.array(z.string().max(120)).min(1).max(20) }),
  z.object({ kind: z.literal("vendor"), vendor: z.string().trim().max(100) }),
  z.object({ kind: z.literal("productType"), productType: z.string().trim().max(100) }),
  z.object({ kind: z.literal("addToCollection"), collectionId: id }),
  z.object({ kind: z.literal("removeFromCollection"), collectionId: id }),
  z.object({ kind: z.literal("archive") }),
  z.object({ kind: z.literal("delete") }),
  z.object({ kind: z.literal("duplicate") }),
]);

export type BulkResult = { ok: true; affected: number; skipped: number; message: string; truncated: boolean } | { ok: false; error: string };

export async function bulkUpdateProducts(selInput: z.input<typeof selection>, opInput: z.input<typeof op>): Promise<BulkResult> {
  const user = await requirePermission("products:write");
  if (!(await limitBy("product-bulk", user.id, 20, 60))) return { ok: false, error: "Too many bulk actions; wait a moment" };
  const s = selection.safeParse(selInput);
  const o = op.safeParse(opInput);
  if (!s.success || !o.success) return { ok: false, error: "Invalid bulk request" };

  const { ids, truncated } = await resolveSelection(s.data.ids ? { ids: s.data.ids } : { filter: s.data.filter }, CAP);
  if (!ids.length) return { ok: false, error: "No products selected" };
  const action = o.data;
  let affected = 0;
  let skipped = 0;
  const slugs: string[] = [];

  try {
    switch (action.kind) {
      case "status":
      case "archive": {
        const status = action.kind === "archive" ? "ARCHIVED" : action.status;
        const rows = await db.product.findMany({ where: { id: { in: ids } }, select: { slug: true } });
        slugs.push(...rows.map((r) => r.slug));
        const r = await db.$transaction(async (tx) => {
          const res = await tx.product.updateMany({ where: { id: { in: ids } }, data: { status } });
          if (status === "ACTIVE") await tx.product.updateMany({ where: { id: { in: ids }, publishedAt: null }, data: { publishedAt: new Date() } });
          return res;
        });
        affected = r.count;
        break;
      }
      case "addTags":
      case "removeTags": {
        const tags = normalizeTags(action.tags);
        if (!tags.length) return { ok: false, error: "No valid tags" };
        const rows = await db.product.findMany({ where: { id: { in: ids } }, select: { id: true, slug: true, tags: true } });
        await db.$transaction(async (tx) => {
          for (const p of rows) {
            const next = action.kind === "addTags" ? addTags(p.tags, tags) : removeTags(p.tags, tags);
            if (next.length === p.tags.length && next.every((t, i) => t === p.tags[i])) { skipped++; continue; }
            await tx.product.update({ where: { id: p.id }, data: { tags: next } });
            affected++;
            slugs.push(p.slug);
          }
        }, { timeout: 30_000 });
        break;
      }
      case "vendor":
      case "productType": {
        const data = action.kind === "vendor" ? { vendor: action.vendor || null } : { productType: action.productType || null };
        const rows = await db.product.findMany({ where: { id: { in: ids } }, select: { slug: true } });
        slugs.push(...rows.map((r) => r.slug));
        affected = (await db.product.updateMany({ where: { id: { in: ids } }, data })).count;
        break;
      }
      case "addToCollection": {
        const col = await db.collection.findUnique({ where: { id: action.collectionId }, select: { id: true } });
        if (!col) return { ok: false, error: "Collection not found" };
        const r = await db.productCollection.createMany({ data: ids.map((productId) => ({ productId, collectionId: col.id })), skipDuplicates: true });
        affected = r.count;
        skipped = ids.length - r.count;
        break;
      }
      case "removeFromCollection": {
        affected = (await db.productCollection.deleteMany({ where: { productId: { in: ids }, collectionId: action.collectionId } })).count;
        break;
      }
      case "delete": {
        const withOrders = await db.productVariant.findMany({ where: { productId: { in: ids }, orderItems: { some: {} } }, select: { productId: true } });
        const blocked = new Set(withOrders.map((v) => v.productId));
        const deletable = ids.filter((x) => !blocked.has(x));
        const rows = await db.product.findMany({ where: { id: { in: deletable } }, select: { slug: true } });
        slugs.push(...rows.map((r) => r.slug));
        affected = (await db.product.deleteMany({ where: { id: { in: deletable } } })).count;
        skipped = blocked.size;
        break;
      }
      case "duplicate": {
        if (ids.length > 50) return { ok: false, error: "Duplicate up to 50 products at a time" };
        for (const pid of ids) {
          const c = await duplicateProductById(pid);
          if (c) { affected++; slugs.push(c.slug); } else skipped++;
        }
        break;
      }
    }
  } catch (e) {
    console.error("bulkUpdateProducts failed", (e as Error)?.message);
    return { ok: false, error: "Bulk action failed; nothing was partially applied for transactional operations" };
  }

  await audit(user.id, `product.bulk.${action.kind}`, undefined, {
    count: ids.length, affected, skipped, truncated,
    ...(action.kind === "status" ? { status: action.status } : {}),
    ...(action.kind === "addToCollection" || action.kind === "removeFromCollection" ? { collectionId: action.collectionId } : {}),
  });
  bustProductCaches(slugs, action.kind.includes("ollection") || action.kind === "delete");
  const verb = affected === 1 ? "product" : "products";
  return {
    ok: true, affected, skipped, truncated,
    message: `${affected} ${verb} updated${skipped ? `, ${skipped} skipped` : ""}${truncated ? ` (limited to the first ${CAP})` : ""}`,
  };
}

const quick = z.object({
  variantId: id,
  price: z.string().trim().optional(),
  /** Absolute stock the admin saw -> wanted; applied as a delta (never overwrites concurrent sales). */
  stockFrom: z.number().int().min(0).max(1_000_000).optional(),
  stockTo: z.number().int().min(0).max(1_000_000).optional(),
});

export async function quickEditVariant(input: z.input<typeof quick>): Promise<{ ok: true; pricePaise: number; stock: number } | { ok: false; error: string }> {
  const user = await requirePermission("products:write");
  if (!(await limitBy("product-quick", user.id, 120, 60))) return { ok: false, error: "Too many edits; slow down" };
  const p = quick.safeParse(input);
  if (!p.success) return { ok: false, error: "Invalid input" };
  const { variantId, price, stockFrom, stockTo } = p.data;
  const v = await db.productVariant.findUnique({ where: { id: variantId }, select: { id: true, pricePaise: true, stock: true, product: { select: { slug: true, id: true } } } });
  if (!v) return { ok: false, error: "Variant not found" };
  let pricePaise = v.pricePaise;
  try {
    await db.$transaction(async (tx) => {
      if (price !== undefined) {
        const paise = rupeesToPaise(price);
        if (paise === null) throw new Error("Invalid price");
        await tx.productVariant.update({ where: { id: v.id }, data: { pricePaise: paise } });
        pricePaise = paise;
      }
      if (stockFrom !== undefined && stockTo !== undefined && stockTo !== stockFrom) {
        const delta = stockTo - stockFrom;
        const res = await tx.productVariant.updateMany({
          where: { id: v.id, ...(delta < 0 ? { stock: { gte: -delta } } : {}) },
          data: { stock: { increment: delta } },
        });
        if (res.count !== 1) throw new Error("Stock changed; reload and retry");
        const after = await tx.productVariant.findUnique({ where: { id: v.id }, select: { stock: true } });
        await tx.inventoryLog.create({ data: { variantId: v.id, delta, reason: "manual", userId: user.id, stockAfter: after?.stock ?? null, note: "Quick edit" } });
      }
    });
  } catch (e) {
    const m = e instanceof Error ? e.message : "";
    return { ok: false, error: /^(Invalid price|Stock changed)/.test(m) ? m : "Update failed" };
  }
  const now = await db.productVariant.findUnique({ where: { id: v.id }, select: { stock: true, pricePaise: true } });
  await audit(user.id, "product.quickEdit", { type: "Product", id: v.product.id }, { variantId, price: price !== undefined, stock: stockTo !== undefined });
  bustProductCaches([v.product.slug]);
  return { ok: true, pricePaise: now?.pricePaise ?? pricePaise, stock: now?.stock ?? 0 };
}
