"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/guard";
import { limitBy } from "@/lib/rate-limit";
import { allocatePidSafe, generateSkuFor } from "./idgen-adapter";

const skuList = z.array(z.string().trim().min(1).max(64)).max(100);

/** Returns the subset of SKUs already used by OTHER products. */
export async function checkSkus(skus: string[], productId?: string): Promise<{ taken: string[] }> {
  const user = await requirePermission("products:write");
  if (!(await limitBy("sku-check", user.id, 240, 60))) return { taken: [] };
  const list = skuList.safeParse(skus);
  if (!list.success) return { taken: [] };
  const rows = await db.productVariant.findMany({
    where: { sku: { in: list.data }, ...(productId ? { productId: { not: productId } } : {}) },
    select: { sku: true },
  });
  return { taken: rows.map((r) => r.sku) };
}

const genSchema = z.object({
  title: z.string().trim().max(200),
  vendor: z.string().trim().max(100).optional(),
  productId: z.string().max(64).optional(),
  variants: z.array(z.object({ options: z.array(z.string().max(40)).max(3) })).min(1).max(100),
});

/** Generates unique SKUs (unique against the DB and against each other) for the given variant option sets. */
export async function generateSkus(input: z.input<typeof genSchema>, reserved: string[] = []): Promise<{ skus: string[] } | { error: string }> {
  const user = await requirePermission("products:write");
  if (!(await limitBy("sku-gen", user.id, 60, 60))) return { error: "Too many requests" };
  const p = genSchema.safeParse(input);
  if (!p.success) return { error: "Invalid input" };
  const { title, vendor, variants, productId } = p.data;
  const used = new Set(reserved.slice(0, 200));
  const out: string[] = [];
  let seq = 1;
  for (const v of variants) {
    let sku = "";
    for (let tries = 0; tries < 50; tries++) {
      const cand = await generateSkuFor({ title, vendor, options: v.options, seq: seq++ });
      if (used.has(cand)) continue;
      const hit = await db.productVariant.findFirst({
        where: { sku: cand, ...(productId ? { productId: { not: productId } } : {}) },
        select: { id: true },
      });
      if (!hit) { sku = cand; break; }
    }
    if (!sku) return { error: "Could not find a free SKU; adjust the ID rules" };
    used.add(sku);
    out.push(sku);
  }
  return { skus: out };
}

/** Allocates the next PID (atomic counter). Skips values already taken. */
export async function generatePid(): Promise<{ pid: string } | { error: string }> {
  const user = await requirePermission("products:write");
  if (!(await limitBy("pid-gen", user.id, 30, 60))) return { error: "Too many requests" };
  for (let i = 0; i < 10; i++) {
    const pid = await allocatePidSafe();
    const hit = await db.product.findUnique({ where: { pid }, select: { id: true } });
    if (!hit) return { pid };
  }
  return { error: "Could not allocate a free PID" };
}

export async function checkPid(pid: string, productId?: string): Promise<{ taken: boolean }> {
  await requirePermission("products:write");
  const v = z.string().trim().min(1).max(40).safeParse(pid);
  if (!v.success) return { taken: false };
  const hit = await db.product.findFirst({ where: { pid: v.data, ...(productId ? { id: { not: productId } } : {}) }, select: { id: true } });
  return { taken: !!hit };
}
