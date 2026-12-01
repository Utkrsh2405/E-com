import { db } from "@/lib/db";
import { getSetting } from "@/lib/settings/store";
import { CROSSSELL_KEY, matchRules, parseRules, type CrossSellRule } from "./crosssell-core";

export { CROSSSELL_KEY } from "./crosssell-core";
export type { CrossSellRule } from "./crosssell-core";

export const getCrossSellRules = () => getSetting<CrossSellRule[]>(CROSSSELL_KEY, parseRules, []);

/**
 * Variant ids to suggest for a cart. Best in-stock ACTIVE variant of each suggested product (cheapest first),
 * excluding variants already in the cart. Returns [] on any failure so carts never break.
 */
export async function getCrossSell(variantIds: string[]): Promise<string[]> {
  try {
    const ids = [...new Set(variantIds.filter((v) => typeof v === "string" && v.length > 0 && v.length <= 64))].slice(0, 100);
    if (ids.length === 0) return [];
    const rules = await getCrossSellRules();
    if (rules.length === 0) return [];
    const cart = await db.productVariant.findMany({ where: { id: { in: ids } }, select: { productId: true } });
    const productIds = matchRules(rules, cart.map((c) => c.productId), 6);
    if (productIds.length === 0) return [];
    const variants = await db.productVariant.findMany({
      where: { productId: { in: productIds }, OR: [{ stock: { gt: 0 } }, { allowBackorder: true }], product: { status: "ACTIVE" }, id: { notIn: ids } },
      orderBy: { pricePaise: "asc" },
      select: { id: true, productId: true },
    });
    const best = new Map<string, string>();
    for (const v of variants) if (!best.has(v.productId)) best.set(v.productId, v.id);
    return productIds.flatMap((p) => (best.has(p) ? [best.get(p) as string] : []));
  } catch {
    return [];
  }
}
