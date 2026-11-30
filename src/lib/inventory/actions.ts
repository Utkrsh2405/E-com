"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit, requirePermission } from "@/lib/guard";
import { bustProductCaches } from "@/lib/products/save-core";
import { limitBy } from "@/lib/rate-limit";
import { adjustStockAtomic, MAX_QTY, planAdjust, type AdjustMode } from "./adjust";
import { parseStockCsv } from "./csv";
import { logStockChange } from "./log";
import { variantHistory } from "./queries";

const REASONS = ["manual", "restock", "correction", "return", "damage"] as const;
const id = z.string().min(1).max(64);
const base = {
  mode: z.enum(["set", "add", "subtract"]),
  reason: z.enum(REASONS).default("manual"),
  note: z.string().trim().max(300).optional(),
};
const one = z.object({ variantId: id, qty: z.number().int().min(-MAX_QTY).max(MAX_QTY), ...base });
const many = z.object({ ids: z.array(id).min(1).max(500), qty: z.number().int().min(-MAX_QTY).max(MAX_QTY), ...base });
const csvIn = z.object({ text: z.string().max(500_000), apply: z.boolean().default(false), ...base });

export type StockResult = { ok: true; message: string; before?: number; after?: number } | { ok: false; error: string };
export type BulkStockResult =
  | { ok: true; message: string; applied: number; failed: { ref: string; error: string }[]; notFound: string[]; applied_rows?: number }
  | { ok: false; error: string };

function after() {
  revalidatePath("/admin/inventory");
}

/** Adjust ONE variant atomically and write an InventoryLog row (same transaction). */
export async function adjustVariantStock(input: z.input<typeof one>): Promise<StockResult> {
  const user = await requirePermission("inventory:write");
  if (!(await limitBy("inventory-adjust", user.id, 120, 60))) return { ok: false, error: "Too many changes; wait a moment" };
  const p = one.safeParse(input);
  if (!p.success) return { ok: false, error: "Invalid request" };
  const { variantId, mode, qty, reason, note } = p.data;
  const v = await db.productVariant.findUnique({ where: { id: variantId }, select: { allowBackorder: true, product: { select: { slug: true } } } });
  if (!v) return { ok: false, error: "Variant not found" };
  const plan = planAdjust(mode, qty, v.allowBackorder);
  if (!plan.ok) return plan;
  const res = await db.$transaction(async (tx) => {
    const r = await adjustStockAtomic(tx, variantId, plan);
    if (r.ok && r.delta !== 0) await logStockChange(tx, { variantId, delta: r.delta, reason, note, userId: user.id, stockAfter: r.after });
    return r;
  });
  if (!res.ok) return res;
  await audit(user.id, "inventory.adjust", { type: "ProductVariant", id: variantId }, { mode, qty, reason, before: res.before, after: res.after });
  bustProductCaches([v.product.slug]);
  after();
  return { ok: true, before: res.before, after: res.after, message: res.delta === 0 ? "No change" : `Stock ${res.before} → ${res.after}` };
}

/** Same adjustment applied to every selected variant; each variant is its own atomic transaction. */
export async function bulkAdjustStock(input: z.input<typeof many>): Promise<BulkStockResult> {
  const user = await requirePermission("inventory:write");
  if (!(await limitBy("inventory-bulk", user.id, 20, 60))) return { ok: false, error: "Too many bulk changes; wait a moment" };
  const p = many.safeParse(input);
  if (!p.success) return { ok: false, error: "Invalid request" };
  const { ids, mode, qty, reason, note } = p.data;
  const variants = await db.productVariant.findMany({ where: { id: { in: ids } }, select: { id: true, sku: true, allowBackorder: true, product: { select: { slug: true } } } });
  const found = new Set(variants.map((v) => v.id));
  const failed: { ref: string; error: string }[] = [];
  const slugs: string[] = [];
  let applied = 0;
  for (const v of variants) {
    const plan = planAdjust(mode, qty, v.allowBackorder);
    if (!plan.ok) { failed.push({ ref: v.sku, error: plan.error }); continue; }
    const r = await db.$transaction(async (tx) => {
      const x = await adjustStockAtomic(tx, v.id, plan);
      if (x.ok && x.delta !== 0) await logStockChange(tx, { variantId: v.id, delta: x.delta, reason, note, userId: user.id, stockAfter: x.after });
      return x;
    });
    if (r.ok) { applied++; slugs.push(v.product.slug); } else failed.push({ ref: v.sku, error: r.error });
  }
  await audit(user.id, "inventory.bulk_adjust", undefined, { mode, qty, reason, requested: ids.length, applied, failed: failed.length });
  bustProductCaches(slugs);
  after();
  return { ok: true, applied, failed, notFound: ids.filter((x) => !found.has(x)), message: `${applied} variant${applied === 1 ? "" : "s"} updated${failed.length ? `, ${failed.length} blocked` : ""}` };
}

/** Bulk 'sku,qty' paste. `apply:false` validates and reports without writing (dry run). */
export async function bulkAdjustFromCsv(input: z.input<typeof csvIn>): Promise<BulkStockResult & { errors?: { line: number; message: string }[] }> {
  const user = await requirePermission("inventory:write");
  if (!(await limitBy("inventory-csv", user.id, 10, 60))) return { ok: false, error: "Too many imports; wait a moment" };
  const p = csvIn.safeParse(input);
  if (!p.success) return { ok: false, error: "Invalid request" };
  const { text, apply, mode, reason, note } = p.data;
  const parsed = parseStockCsv(text);
  if (!parsed.rows.length) return { ok: false, error: parsed.errors[0] ? `${parsed.errors[0].message} (line ${parsed.errors[0].line})` : "No rows found. Use one 'sku,qty' per line." };
  const variants = await db.productVariant.findMany({
    where: { sku: { in: parsed.rows.map((r) => r.sku), mode: "insensitive" } },
    select: { id: true, sku: true, allowBackorder: true, product: { select: { slug: true } } },
  });
  const bySku = new Map(variants.map((v) => [v.sku.toLowerCase(), v]));
  const failed: { ref: string; error: string }[] = [];
  const notFound: string[] = [];
  const slugs: string[] = [];
  let applied = 0;
  for (const row of parsed.rows) {
    const v = bySku.get(row.sku.toLowerCase());
    if (!v) { notFound.push(row.sku); continue; }
    const plan = planAdjust(mode as AdjustMode, row.qty, v.allowBackorder);
    if (!plan.ok) { failed.push({ ref: row.sku, error: plan.error }); continue; }
    if (!apply) { applied++; continue; }
    const r = await db.$transaction(async (tx) => {
      const x = await adjustStockAtomic(tx, v.id, plan);
      if (x.ok && x.delta !== 0) await logStockChange(tx, { variantId: v.id, delta: x.delta, reason, note: note ?? "CSV paste", userId: user.id, stockAfter: x.after });
      return x;
    });
    if (r.ok) { applied++; slugs.push(v.product.slug); } else failed.push({ ref: row.sku, error: r.error });
  }
  if (apply) {
    await audit(user.id, "inventory.csv_adjust", undefined, { mode, reason, rows: parsed.rows.length, applied, failed: failed.length, notFound: notFound.length });
    bustProductCaches(slugs);
    after();
  }
  return {
    ok: true, applied, failed, notFound, errors: parsed.errors,
    message: apply ? `${applied} updated, ${failed.length} blocked, ${notFound.length} SKU${notFound.length === 1 ? "" : "s"} not found` : `${applied} row${applied === 1 ? "" : "s"} ready to apply`,
  };
}

export async function getVariantHistory(variantId: string) {
  await requirePermission("products:read");
  const v = id.safeParse(variantId);
  if (!v.success) return [];
  return variantHistory(v.data);
}
