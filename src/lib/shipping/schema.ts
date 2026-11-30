import { z } from "zod";
import { COUNTRIES, INDIAN_STATES } from "@/lib/markets/countries";
import { REST_OF_WORLD } from "./match";
import { toMinor, BASE_CURRENCY } from "./money";

export type FormState = { error?: string; ok?: string; fieldErrors?: Record<string, string> } | undefined;

const ISO = new Set(COUNTRIES.map((c) => c.iso2));
const STATE_NAMES = new Set(INDIAN_STATES.map((s) => s.name));

export const zoneSchema = z
  .object({
    id: z.string().max(40).optional(),
    name: z.string().trim().min(1, "Name is required").max(80),
    countries: z.array(z.string()).min(1, "Pick at least one country").max(300),
    states: z.array(z.string().trim().min(1).max(60)).max(60).default([]),
    isActive: z.boolean(),
  })
  .superRefine((z0, ctx) => {
    for (const c of z0.countries) {
      if (c !== REST_OF_WORLD && !ISO.has(c)) ctx.addIssue({ code: "custom", path: ["countries"], message: `Unknown country ${c}` });
    }
    if (z0.states.length) {
      if (z0.countries.length !== 1 || z0.countries[0] !== "IN") {
        ctx.addIssue({ code: "custom", path: ["states"], message: "State-level zones are supported for India only (select only India)" });
      }
      for (const s of z0.states) if (!STATE_NAMES.has(s)) ctx.addIssue({ code: "custom", path: ["states"], message: `Unknown state ${s}` });
    }
  });

const intOrNull = (label: string, max = 100_000_000) =>
  z.preprocess(
    (v) => (v === "" || v == null ? null : Number(v)),
    z.number({ error: `${label} must be a number` }).int(`${label} must be a whole number`).min(0, `${label} cannot be negative`).max(max).nullable(),
  );

export const RATE_TYPES = ["FLAT", "WEIGHT_BASED", "PRICE_BASED", "FREE", "PICKUP"] as const;

/** Money fields arrive as decimal strings in the rate's currency and are converted with toMinor(). */
export const rateFormSchema = z.object({
  id: z.string().max(40).optional(),
  zoneId: z.string().min(1).max(40),
  name: z.string().trim().min(1, "Name is required").max(80),
  type: z.enum(RATE_TYPES),
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, "Use a 3-letter currency code").optional().or(z.literal("")),
  price: z.string().max(20).default(""),
  minWeightGrams: intOrNull("Min weight"),
  maxWeightGrams: intOrNull("Max weight"),
  minSubtotal: z.string().max(20).default(""),
  maxSubtotal: z.string().max(20).default(""),
  freeOver: z.string().max(20).default(""),
  etaMinDays: intOrNull("ETA min", 365),
  etaMaxDays: intOrNull("ETA max", 365),
  codAvailable: z.boolean(),
  codFee: z.string().max(20).default(""),
  isActive: z.boolean(),
});

export type RateData = {
  id?: string;
  zoneId: string;
  name: string;
  type: (typeof RATE_TYPES)[number];
  pricePaise: number;
  currency: string | null;
  minWeightGrams: number | null;
  maxWeightGrams: number | null;
  minSubtotalPaise: number | null;
  maxSubtotalPaise: number | null;
  freeOverPaise: number | null;
  etaMinDays: number | null;
  etaMaxDays: number | null;
  codAvailable: boolean;
  codFeePaise: number;
  isActive: boolean;
};

/** Converts + cross-validates the parsed form into DB-ready data (minor units, band ordering, type rules). */
export function toRateData(f: z.infer<typeof rateFormSchema>): { data?: RateData; fieldErrors?: Record<string, string> } {
  const cur = f.currency || BASE_CURRENCY;
  const errs: Record<string, string> = {};
  const money = (key: keyof typeof f, label: string, required = false) => {
    const raw = String(f[key] ?? "").trim();
    if (!raw) {
      if (required) errs[key] = `${label} is required`;
      return null;
    }
    const m = toMinor(raw, cur);
    if (m == null) errs[key] = `${label} must be a positive amount`;
    return m;
  };
  const price = f.type === "FREE" ? 0 : money("price", "Price", f.type !== "PICKUP") ?? 0;
  const minSub = money("minSubtotal", "Min subtotal");
  const maxSub = money("maxSubtotal", "Max subtotal");
  const freeOver = f.type === "FREE" || f.type === "PICKUP" ? (f.type === "FREE" ? money("freeOver", "Free over") : null) : money("freeOver", "Free over");
  const codFee = f.codAvailable ? money("codFee", "COD fee") ?? 0 : 0;
  if (f.minWeightGrams != null && f.maxWeightGrams != null && f.minWeightGrams >= f.maxWeightGrams) errs.maxWeightGrams = "Max weight must be greater than min";
  if (minSub != null && maxSub != null && minSub >= maxSub) errs.maxSubtotal = "Max subtotal must be greater than min";
  if (f.etaMinDays != null && f.etaMaxDays != null && f.etaMinDays > f.etaMaxDays) errs.etaMaxDays = "Max days must be at least min days";
  if (f.type === "WEIGHT_BASED" && f.minWeightGrams == null && f.maxWeightGrams == null) errs.minWeightGrams = "Set a min and/or max weight";
  if (f.type === "PRICE_BASED" && minSub == null && maxSub == null) errs.minSubtotal = "Set a min and/or max subtotal";
  if (Object.keys(errs).length) return { fieldErrors: errs };
  return {
    data: {
      id: f.id || undefined,
      zoneId: f.zoneId,
      name: f.name,
      type: f.type,
      pricePaise: price,
      currency: f.currency ? f.currency : null,
      minWeightGrams: f.minWeightGrams,
      maxWeightGrams: f.maxWeightGrams,
      minSubtotalPaise: minSub,
      maxSubtotalPaise: maxSub,
      freeOverPaise: freeOver,
      etaMinDays: f.etaMinDays,
      etaMaxDays: f.etaMaxDays,
      codAvailable: f.codAvailable,
      codFeePaise: codFee,
      isActive: f.isActive,
    },
  };
}

export const testerSchema = z.object({
  country: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/, "Choose a country"),
  state: z.string().trim().max(60).optional().default(""),
  postalCode: z.string().trim().max(12).optional().default(""),
  subtotal: z.string().max(20).default("0"),
  weightGrams: z.preprocess((v) => (v === "" || v == null ? 0 : Number(v)), z.number().int().min(0).max(100_000_000)),
  cod: z.boolean(),
});
