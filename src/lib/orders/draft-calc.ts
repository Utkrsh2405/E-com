import { z } from "zod";
import { computeTotals, type Totals } from "@/lib/checkout/totals";

// PURE draft-order maths + input schema. All money is integer minor units of the store base currency.

export const MAX_MINOR = 2_000_000_000;
const minor = z.number().int().min(0).max(MAX_MINOR);

export const draftInputSchema = z.object({
  customer: z
    .object({
      id: z.string().min(1).max(64).optional(),
      email: z.string().trim().toLowerCase().email().max(200).optional(),
      name: z.string().trim().max(120).optional(),
      phone: z.string().trim().max(30).optional(),
    })
    .default({}),
  lines: z
    .array(
      z.object({
        variantId: z.string().min(1).max(64),
        quantity: z.number().int().min(1).max(9999),
        overridePaise: minor.optional(),
        overrideReason: z.string().trim().max(200).optional(),
      }),
    )
    .max(100)
    .default([]),
  customLines: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(160),
        unitPaise: minor,
        quantity: z.number().int().min(1).max(9999),
      }),
    )
    .max(20)
    .default([]),
  manualDiscount: z
    .object({
      type: z.enum(["percent", "fixed"]),
      /** percent: basis points (1000 = 10%); fixed: minor units */
      value: z.number().int().min(0).max(MAX_MINOR),
      reason: z.string().trim().max(200).optional(),
    })
    .nullable()
    .default(null),
  code: z.string().trim().max(40).optional(),
  shipping: z
    .discriminatedUnion("mode", [
      z.object({ mode: z.literal("none") }),
      z.object({ mode: z.literal("rate"), rateId: z.string().min(1).max(64) }),
      z.object({ mode: z.literal("custom"), name: z.string().trim().min(1).max(80), pricePaise: minor }),
    ])
    .default({ mode: "none" }),
  address: z
    .object({
      name: z.string().trim().max(120).default(""),
      phone: z.string().trim().max(30).default(""),
      line1: z.string().trim().max(200).default(""),
      line2: z.string().trim().max(200).optional(),
      city: z.string().trim().max(100).default(""),
      state: z.string().trim().max(100).default(""),
      postalCode: z.string().trim().max(12).default(""),
      country: z.string().trim().length(2).toUpperCase().default("IN"),
    })
    .default({ name: "", phone: "", line1: "", city: "", state: "", postalCode: "", country: "IN" }),
  notes: z.string().trim().max(2000).optional(),
  tags: z.array(z.string().max(30)).max(20).default([]),
});
export type DraftInput = z.infer<typeof draftInputSchema>;

/** Manual discount in minor units, clamped to [0, subtotal]. */
export function manualDiscountPaise(d: DraftInput["manualDiscount"], subtotalPaise: number): number {
  if (!d || subtotalPaise <= 0) return 0;
  const raw = d.type === "percent" ? Math.floor((subtotalPaise * Math.min(d.value, 10_000)) / 10_000) : d.value;
  return Math.max(0, Math.min(subtotalPaise, raw));
}

export type DraftLineCalc = { id: string; unitPaise: number; qty: number };

/**
 * Totals for a draft. `orderDiscountPaise` is the combined (manual + code) merchandise discount, clamped to the
 * subtotal by computeTotals; `taxPaise` must be computed on the NET amounts by the caller.
 */
export function assembleDraftTotals(a: {
  lines: DraftLineCalc[];
  orderDiscountPaise: number;
  shippingPaise: number;
  shippingDiscountPaise?: number;
  taxPaise: number;
  pricesIncludeTax: boolean;
}): Totals {
  return computeTotals({
    lines: a.lines,
    orderDiscountPaise: a.orderDiscountPaise,
    shippingPaise: a.shippingPaise,
    shippingDiscountPaise: a.shippingDiscountPaise ?? 0,
    taxPaise: a.taxPaise,
    pricesIncludeTax: a.pricesIncludeTax,
  });
}

/** Overrides below zero cannot happen (schema), but a changed price must carry a reason. */
export function overrideProblems(lines: DraftInput["lines"], basePrices: Map<string, number>): string | null {
  for (const l of lines) {
    const base = basePrices.get(l.variantId);
    if (l.overridePaise !== undefined && base !== undefined && l.overridePaise !== base && !l.overrideReason?.trim()) {
      return "Give a reason for every custom price.";
    }
  }
  return null;
}
