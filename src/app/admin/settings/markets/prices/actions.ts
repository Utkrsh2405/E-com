"use server";

import { revalidateTag } from "next/cache";
import { db } from "@/lib/db";
import { audit, requirePermission } from "@/lib/guard";
import { limitBy } from "@/lib/rate-limit";
import { CSV_MAX_BYTES, parseCsv, unsafeCell } from "@/lib/markets/csv";
import { planPriceImport, type ExistingPrice, type Plan, type PlanItem, type PlanVariant } from "@/lib/markets/import-plan";
import { parseMajor } from "@/lib/markets/pricing";
import { priceChangesSchema } from "@/lib/markets/schema";

export type SaveResult = { ok?: string; error?: string; cellErrors?: Record<string, string> };

function bust() {
  revalidateTag("markets", "max");
  revalidateTag("products", "max");
}

export async function savePriceChanges(input: unknown): Promise<SaveResult> {
  const user = await requirePermission("markets:manage");
  if (!(await limitBy("market-prices", user.id, 60, 60))) return { error: "Too many saves. Wait a moment." };
  const parsed = priceChangesSchema.safeParse(input);
  if (!parsed.success) return { error: "Invalid payload (max 2000 changes per save)." };
  const changes = parsed.data;

  const marketIds = [...new Set(changes.map((c) => c.marketId))];
  const variantIds = [...new Set(changes.map((c) => c.variantId))];
  const [markets, variants] = await Promise.all([
    db.market.findMany({ where: { id: { in: marketIds } }, select: { id: true, currency: true, isPrimary: true } }),
    db.productVariant.findMany({ where: { id: { in: variantIds } }, select: { id: true } }),
  ]);
  const mById = new Map(markets.map((m) => [m.id, m]));
  const vSet = new Set(variants.map((v) => v.id));

  const cellErrors: Record<string, string> = {};
  const upserts: { variantId: string; marketId: string; pricePaise: number; comparePaise: number | null }[] = [];
  const deletes: { variantId: string; marketId: string }[] = [];
  const seen = new Set<string>();
  for (const c of changes) {
    const key = `${c.variantId}:${c.marketId}`;
    const m = mById.get(c.marketId);
    if (seen.has(key)) { cellErrors[key] = "Duplicate change"; continue; }
    seen.add(key);
    if (!m || !vSet.has(c.variantId)) { cellErrors[key] = "Unknown variant or market"; continue; }
    if (m.isPrimary) { cellErrors[key] = "Primary market uses the base price"; continue; }
    if (c.price.trim() === "") { deletes.push({ variantId: c.variantId, marketId: c.marketId }); continue; }
    const price = parseMajor(c.price, m.currency);
    if (price === null || price <= 0) { cellErrors[key] = `Invalid price for ${m.currency}`; continue; }
    let compare: number | null = null;
    if (c.compare.trim() !== "") {
      compare = parseMajor(c.compare, m.currency);
      if (compare === null) { cellErrors[key] = "Invalid compare price"; continue; }
      if (compare <= price) { cellErrors[key] = "Compare price must be above price"; continue; }
    }
    upserts.push({ variantId: c.variantId, marketId: c.marketId, pricePaise: price, comparePaise: compare });
  }
  if (Object.keys(cellErrors).length) return { error: `${Object.keys(cellErrors).length} cell(s) are invalid. Nothing was saved.`, cellErrors };

  await db.$transaction(
    async (tx) => {
      for (const d of deletes) await tx.variantMarketPrice.deleteMany({ where: d });
      for (const u of upserts) {
        await tx.variantMarketPrice.upsert({
          where: { variantId_marketId: { variantId: u.variantId, marketId: u.marketId } },
          update: { pricePaise: u.pricePaise, comparePaise: u.comparePaise },
          create: u,
        });
      }
    },
    { timeout: 60_000 },
  );
  await audit(user.id, "market.prices.bulk_edit", undefined, { upserts: upserts.length, removed: deletes.length });
  bust();
  return { ok: `Saved ${upserts.length} price(s)${deletes.length ? `, removed ${deletes.length}` : ""}.` };
}

// ---------------------------------------------------------------- CSV import

const chunk = <T,>(a: T[], n: number) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));

async function buildPlan(csv: string): Promise<Plan> {
  const markets = await db.market.findMany({ select: { id: true, handle: true, currency: true, isPrimary: true } });
  let skus: string[] = [];
  try {
    const rows = parseCsv(csv);
    const idx = rows[0]?.findIndex((h) => h.trim().toLowerCase() === "sku") ?? -1;
    if (idx >= 0) skus = [...new Set(rows.slice(1).map((r) => unsafeCell((r[idx] ?? "").trim())).filter(Boolean))];
  } catch {
    /* planner reports the parse error */
  }
  const variantsBySku = new Map<string, PlanVariant>();
  for (const part of chunk(skus, 5000)) {
    for (const v of await db.productVariant.findMany({ where: { sku: { in: part } }, select: { id: true, sku: true } })) variantsBySku.set(v.sku, v);
  }
  const existing = new Map<string, ExistingPrice>();
  const ids = [...variantsBySku.values()].map((v) => v.id);
  for (const part of chunk(ids, 5000)) {
    for (const p of await db.variantMarketPrice.findMany({ where: { variantId: { in: part } }, select: { variantId: true, marketId: true, pricePaise: true, comparePaise: true } })) {
      existing.set(`${p.variantId}:${p.marketId}`, { pricePaise: p.pricePaise, comparePaise: p.comparePaise });
    }
  }
  return planPriceImport(csv, { markets, variantsBySku, existing });
}

export type PreviewResult = { error?: string; counts?: Plan["counts"]; sample?: PlanItem[]; errors?: PlanItem[]; total?: number };

export async function previewPriceImport(csv: string): Promise<PreviewResult> {
  const user = await requirePermission("markets:manage");
  if (typeof csv !== "string" || csv.length > CSV_MAX_BYTES) return { error: "File is too large (max 2 MB)." };
  if (!(await limitBy("market-import", user.id, 20, 60))) return { error: "Too many imports. Wait a moment." };
  const plan = await buildPlan(csv);
  if (plan.fatal) return { error: plan.fatal };
  return {
    counts: plan.counts,
    total: plan.items.length,
    sample: plan.items.filter((i) => i.action !== "unchanged" && i.action !== "error").slice(0, 100),
    errors: plan.items.filter((i) => i.action === "error").slice(0, 100),
  };
}

export async function applyPriceImport(csv: string, skipErrors: boolean): Promise<SaveResult> {
  const user = await requirePermission("markets:manage");
  if (typeof csv !== "string" || csv.length > CSV_MAX_BYTES) return { error: "File is too large (max 2 MB)." };
  if (!(await limitBy("market-import", user.id, 20, 60))) return { error: "Too many imports. Wait a moment." };
  // Never trust the preview: re-validate and re-plan from the raw file.
  const plan = await buildPlan(csv);
  if (plan.fatal) return { error: plan.fatal };
  if (plan.counts.error > 0 && !skipErrors) return { error: `${plan.counts.error} row(s) have errors. Fix the file or choose to skip invalid rows.` };
  const creates = plan.items.filter((i) => i.action === "create");
  const updates = plan.items.filter((i) => i.action === "update");
  const removes = plan.items.filter((i) => i.action === "remove");
  if (!creates.length && !updates.length && !removes.length) return { ok: "Nothing to change." };

  await db.$transaction(
    async (tx) => {
      for (const part of chunk(creates, 1000)) {
        await tx.variantMarketPrice.createMany({
          data: part.map((i) => ({ variantId: i.variantId!, marketId: i.marketId!, pricePaise: i.newPrice!, comparePaise: i.newCompare ?? null })),
          skipDuplicates: true,
        });
      }
      for (const i of updates) {
        await tx.variantMarketPrice.update({
          where: { variantId_marketId: { variantId: i.variantId!, marketId: i.marketId! } },
          data: { pricePaise: i.newPrice!, comparePaise: i.newCompare ?? null },
        });
      }
      for (const i of removes) await tx.variantMarketPrice.deleteMany({ where: { variantId: i.variantId!, marketId: i.marketId! } });
    },
    { timeout: 120_000, maxWait: 10_000 },
  );
  await audit(user.id, "market.prices.import", undefined, { created: creates.length, updated: updates.length, removed: removes.length, skipped: plan.counts.error });
  bust();
  return { ok: `Imported: ${creates.length} created, ${updates.length} updated, ${removes.length} removed.` };
}
