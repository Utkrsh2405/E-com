import { z } from "zod";

// PURE cross-sell rules: "when product X is in the cart, suggest product Y".
export const CROSSSELL_KEY = "crosssell-rules";
export const MAX_RULES = 100;

const id = z.string().trim().min(1).max(64);

export const crossSellRuleSchema = z.object({
  id: z.string().trim().min(1).max(40).regex(/^[A-Za-z0-9_-]+$/),
  name: z.string().trim().max(80).default(""),
  enabled: z.boolean().default(true),
  /** Rule fires when ANY of these products is in the cart. */
  whenProductIds: z.array(id).min(1).max(50),
  /** Products to suggest, in priority order. */
  suggestProductIds: z.array(id).min(1).max(20),
  priority: z.number().int().min(0).max(1000).default(100),
});
export type CrossSellRule = z.infer<typeof crossSellRuleSchema>;

export const crossSellRulesSchema = z.array(crossSellRuleSchema).max(MAX_RULES);

export function parseRules(v: unknown): CrossSellRule[] {
  const out: CrossSellRule[] = [];
  if (!Array.isArray(v)) return out;
  for (const r of v) {
    const p = crossSellRuleSchema.safeParse(r);
    if (p.success) out.push(p.data);
  }
  return out;
}

/** Ordered, de-duplicated product ids to suggest; never suggests something already in the cart. */
export function matchRules(rules: CrossSellRule[], cartProductIds: string[], max = 6): string[] {
  const inCart = new Set(cartProductIds);
  const active = rules.filter((r) => r.enabled && r.whenProductIds.some((p) => inCart.has(p))).sort((a, b) => a.priority - b.priority);
  const out: string[] = [];
  const seen = new Set<string>();
  for (const r of active) {
    for (const p of r.suggestProductIds) {
      if (inCart.has(p) || seen.has(p)) continue;
      seen.add(p);
      out.push(p);
      if (out.length >= max) return out;
    }
  }
  return out;
}
