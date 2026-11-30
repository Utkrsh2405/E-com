import { db } from "@/lib/db";
import { parseRuleSet } from "./rules";
import { translateRules, type W } from "./translate";

export { translateCondition, translateRules } from "./translate";

const HARD_CAP = 5000;

export type SmartOptions = { activeOnly?: boolean; limit?: number };

/** Product ids matching a collection's stored `rules` JSON (tolerant: bad/missing rules => []). */
export async function getSmartCollectionProductIds(rules: unknown, opts: SmartOptions = {}): Promise<string[]> {
  const where = translateRules(parseRuleSet(rules));
  if (!where) return [];
  const rows = await db.product.findMany({
    where: { AND: [where, ...(opts.activeOnly === false ? [] : [{ status: "ACTIVE" as const }])] },
    select: { id: true },
    orderBy: { createdAt: "desc" },
    take: Math.min(opts.limit ?? HARD_CAP, HARD_CAP),
  });
  return rows.map((r) => r.id);
}

export async function previewSmartRules(rules: unknown, activeOnly = true) {
  const where = translateRules(parseRuleSet(rules));
  if (!where) return { count: 0, sample: [] as { id: string; title: string; status: string; vendor: string | null }[] };
  const full: W = { AND: [where, ...(activeOnly ? [{ status: "ACTIVE" as const }] : [])] };
  const [count, sample] = await Promise.all([
    db.product.count({ where: full }),
    db.product.findMany({ where: full, orderBy: { createdAt: "desc" }, take: 20, select: { id: true, title: true, status: true, vendor: true } }),
  ]);
  return { count, sample };
}
