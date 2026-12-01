"use server";

import { revalidateTag } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit, requirePermission } from "@/lib/guard";
import { setSetting } from "@/lib/settings/store";
import { ID_RULES_KEY, allocatePid, generateUniqueSku, getIdRules, validateRules } from "@/lib/skugen";

export type SaveResult = { ok: true; warnings: string[] } | { ok: false; errors: string[] };

export async function saveIdRules(input: unknown): Promise<SaveResult> {
  const user = await requirePermission("settings:manage");
  const v = validateRules(input);
  if (!v.ok) return v;
  await setSetting(ID_RULES_KEY, v.rules);
  await audit(user.id, "settings.id-rules.update", { type: "StoreSetting", id: ID_RULES_KEY }, { skuPattern: v.rules.sku.pattern, pidPrefix: v.rules.pid.prefix });
  return { ok: true, warnings: v.warnings };
}

const backfillInput = z.object({ dryRun: z.boolean(), pids: z.boolean(), skus: z.boolean() });

export type BackfillResult =
  | {
      ok: true;
      dryRun: boolean;
      pidsMissing: number;
      skusMissing: number;
      processed: { pids: number; skus: number };
      remaining: number;
      samples: { product: string; kind: "PID" | "SKU"; value?: string }[];
    }
  | { ok: false; error: string };

const BATCH = 200;
/** A SKU counts as "missing" when blank or an obvious placeholder. */
const skuMissingWhere = {
  OR: [{ sku: "" }, { sku: { startsWith: "TEMP-", mode: "insensitive" as const } }, { sku: { startsWith: "TMP-", mode: "insensitive" as const } }, { sku: { startsWith: "NEW-", mode: "insensitive" as const } }],
};

/** Backfills missing PIDs / placeholder SKUs in batches of 200. Run dry-run first; apply repeatedly until remaining is 0. */
export async function backfillIds(input: unknown): Promise<BackfillResult> {
  const user = await requirePermission("settings:manage");
  const p = backfillInput.safeParse(input);
  if (!p.success) return { ok: false, error: "Invalid request" };
  const { dryRun, pids, skus } = p.data;

  const [pidsMissing, skusMissing] = await Promise.all([db.product.count({ where: { pid: null } }), db.productVariant.count({ where: skuMissingWhere })]);
  const samples: { product: string; kind: "PID" | "SKU"; value?: string }[] = [];
  const processed = { pids: 0, skus: 0 };
  const rules = await getIdRules();

  if (pids) {
    const rows = await db.product.findMany({ where: { pid: null }, select: { id: true, title: true }, orderBy: { createdAt: "asc" }, take: dryRun ? 5 : BATCH });
    for (const r of rows) {
      if (dryRun) {
        samples.push({ product: r.title, kind: "PID" });
        continue;
      }
      const pid = await allocatePid(rules);
      // Guarded update: never overwrite a PID that another request set meanwhile.
      const res = await db.product.updateMany({ where: { id: r.id, pid: null }, data: { pid } });
      if (res.count) {
        processed.pids++;
        if (samples.length < 10) samples.push({ product: r.title, kind: "PID", value: pid });
      }
    }
  }
  if (skus) {
    const rows = await db.productVariant.findMany({
      where: skuMissingWhere,
      select: { id: true, sku: true, title: true, option1: true, option2: true, option3: true, product: { select: { title: true, vendor: true } } },
      orderBy: { id: "asc" },
      take: dryRun ? 5 : BATCH,
    });
    const reserved = new Set<string>();
    for (const r of rows) {
      if (dryRun) {
        samples.push({ product: r.product.title, kind: "SKU", value: r.sku || undefined });
        continue;
      }
      const sku = await generateUniqueSku({ title: r.product.title, vendor: r.product.vendor, options: [r.option1, r.option2, r.option3].filter((o): o is string => !!o) }, { rules, reserved });
      const res = await db.productVariant.updateMany({ where: { id: r.id, sku: r.sku }, data: { sku } });
      if (res.count) {
        processed.skus++;
        if (samples.length < 10) samples.push({ product: r.product.title, kind: "SKU", value: sku });
      }
    }
  }

  if (!dryRun) {
    await audit(user.id, "ids.backfill", { type: "Catalog", id: "ids" }, { pids: processed.pids, skus: processed.skus });
    revalidateTag("products", "max");
  }
  const remaining = dryRun ? (pids ? pidsMissing : 0) + (skus ? skusMissing : 0) : Math.max(0, (pids ? pidsMissing - processed.pids : 0) + (skus ? skusMissing - processed.skus : 0));
  return { ok: true, dryRun, pidsMissing, skusMissing, processed, remaining, samples };
}
