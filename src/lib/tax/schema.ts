import { z } from "zod";
import { COUNTRIES, INDIAN_STATES } from "@/lib/markets/countries";

export type FormState = { error?: string; ok?: string; fieldErrors?: Record<string, string> } | undefined;

const ISO = new Set(COUNTRIES.map((c) => c.iso2));
const STATES = new Set(INDIAN_STATES.map((s) => s.name));

/** "18", "2.5" -> basis points (1800, 250). Returns null for invalid input or >100%. */
export function pctToBp(input: string): number | null {
  const t = input.trim().replace(/%$/, "");
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(t)) return null;
  const bp = Math.round(parseFloat(t) * 100);
  return bp >= 0 && bp <= 10000 ? bp : null;
}

export const taxRuleSchema = z
  .object({
    id: z.string().max(40).optional(),
    name: z.string().trim().min(1, "Name is required").max(80),
    country: z.string().trim().toUpperCase(),
    state: z.string().trim().max(60).optional().default(""),
    ratePct: z.string().max(8),
    inclusive: z.boolean(),
    hsnPrefix: z.string().trim().max(8).optional().default(""),
    productType: z.string().trim().max(60).optional().default(""),
    isActive: z.boolean(),
  })
  .superRefine((r, ctx) => {
    if (r.country !== "*" && !ISO.has(r.country)) ctx.addIssue({ code: "custom", path: ["country"], message: "Choose a country or Everywhere" });
    if (pctToBp(r.ratePct) == null) ctx.addIssue({ code: "custom", path: ["ratePct"], message: "Rate must be 0-100 with up to 2 decimals" });
    if (r.hsnPrefix && !/^\d{2,8}$/.test(r.hsnPrefix)) ctx.addIssue({ code: "custom", path: ["hsnPrefix"], message: "HSN prefix is 2-8 digits" });
    if (r.state) {
      if (r.country === "*") ctx.addIssue({ code: "custom", path: ["state"], message: "State needs a specific country" });
      if (r.country === "IN" && !STATES.has(r.state)) ctx.addIssue({ code: "custom", path: ["state"], message: "Unknown Indian state" });
    }
  });

export const taxTestSchema = z.object({
  country: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/, "Choose a country"),
  state: z.string().trim().max(60).optional().default(""),
  hsn: z.string().trim().max(8).optional().default(""),
  productType: z.string().trim().max(60).optional().default(""),
  price: z.string().max(20),
  quantity: z.preprocess((v) => Number(v || 1), z.number().int().min(1).max(10000)),
  shipping: z.string().max(20).default("0"),
  mode: z.enum(["rule", "inclusive", "exclusive"]),
});
