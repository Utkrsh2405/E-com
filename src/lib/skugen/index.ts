import { db } from "@/lib/db";
import { getSetting, nextCounter } from "@/lib/settings/store";
import {
  DEFAULT_ID_RULES,
  counterToPidNumber,
  formatPid,
  generateSku as generateSkuPure,
  makeUnique,
  parseIdRules,
  type IdRules,
  type SkuContext,
} from "./rules";

export * from "./rules";

export const ID_RULES_KEY = "id-rules";

export function getIdRules(): Promise<IdRules> {
  return getSetting(ID_RULES_KEY, parseIdRules, DEFAULT_ID_RULES);
}

/** Atomically allocates the next PID (e.g. PID-000123). Skips values already taken by a product. */
export async function allocatePid(rules?: IdRules): Promise<string> {
  const r = (rules ?? (await getIdRules())).pid;
  for (let i = 0; i < 50; i++) {
    const pid = formatPid(r, counterToPidNumber(r, await nextCounter("pid")));
    const hit = await db.product.findUnique({ where: { pid }, select: { id: true } });
    if (!hit) return pid;
  }
  throw new Error("Could not allocate a unique PID");
}

/**
 * Generates a SKU unique against the DB and against `reserved` (lower-cased SKUs already chosen in the same
 * batch; the chosen one is added to it). Uses an atomic counter for {SEQn}.
 */
export async function generateUniqueSku(
  ctx: Omit<SkuContext, "seq">,
  opts: { rules?: IdRules; reserved?: Set<string> } = {},
): Promise<string> {
  const rules = opts.rules ?? (await getIdRules());
  const reserved = opts.reserved ?? new Set<string>();
  const sep = rules.sku.separator || "-";
  for (let attempt = 0; attempt < 20; attempt++) {
    const seq = await nextCounter("sku");
    const base = generateSkuPure(rules.sku, { ...ctx, seq });
    const candidates = [base, ...Array.from({ length: 10 }, (_, i) => `${base}${sep}${i + 2}`)];
    const existing = await db.productVariant.findMany({ where: { sku: { in: candidates } }, select: { sku: true } });
    const taken = new Set(existing.map((e) => e.sku.toLowerCase()));
    const sku = candidates.find((c) => !taken.has(c.toLowerCase()) && !reserved.has(c.toLowerCase()));
    if (sku) {
      reserved.add(sku.toLowerCase());
      return sku;
    }
  }
  // Extremely unlikely: fall back to a pure uniqueness walk with a random suffix.
  const seq = await nextCounter("sku");
  const base = generateSkuPure(rules.sku, { ...ctx, seq });
  return makeUnique(base, (s) => reserved.has(s.toLowerCase()), sep) + sep + Date.now().toString(36).toUpperCase();
}

/** Convenience for product forms: SKU for one variant of a (possibly unsaved) product. */
export async function generateSkuForProduct(args: { title: string; vendor?: string | null; options?: string[] }): Promise<string> {
  return generateUniqueSku({ title: args.title, vendor: args.vendor, options: args.options ?? [] });
}
