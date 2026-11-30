import { z } from "zod";
import { isCountryCode } from "./countries";
import { ROUNDING_MODES } from "./pricing";

export type MarketFormState = { error?: string; ok?: string; fieldErrors?: Record<string, string> } | undefined;

const validCurrency = (c: string) => {
  try {
    new Intl.NumberFormat("en", { style: "currency", currency: c });
    return true;
  } catch {
    return false;
  }
};

export const marketSchema = z.object({
  id: z.string().min(1).max(40).optional(),
  name: z.string().trim().min(1, "Name is required").max(80),
  handle: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, "Handle is required")
    .max(40)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Lowercase letters, numbers and dashes only"),
  countries: z
    .array(z.string())
    .min(1, "Select at least one country")
    .max(250)
    .refine((a) => a.every(isCountryCode), "Unknown country code"),
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}$/, "Use a 3-letter ISO 4217 code")
    .refine(validCurrency, "Unsupported currency"),
  fxRate: z.number().positive("Must be greater than 0").max(1e9).nullable(),
  /** Percent, e.g. 5 = +5%. Stored as basis points. */
  adjustmentPct: z.number().min(-90, "At least -90%").max(500, "At most +500%"),
  roundingMode: z.enum(ROUNDING_MODES),
  includesTax: z.boolean(),
  isActive: z.boolean(),
});

export function parseMarketForm(fd: FormData) {
  const num = (k: string) => {
    const s = String(fd.get(k) ?? "").trim();
    if (s === "") return null;
    const n = Number(s);
    return Number.isFinite(n) ? n : Number.NaN;
  };
  const countries = String(fd.get("countries") ?? "")
    .split(",")
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
  const adj = num("adjustmentPct");
  return marketSchema.safeParse({
    id: String(fd.get("id") ?? "") || undefined,
    name: fd.get("name") ?? "",
    handle: fd.get("handle") ?? "",
    countries: [...new Set(countries)],
    currency: fd.get("currency") ?? "",
    fxRate: num("fxRate"),
    adjustmentPct: adj ?? 0,
    roundingMode: fd.get("roundingMode") ?? "none",
    includesTax: fd.get("includesTax") === "on",
    isActive: fd.get("isActive") === "on",
  });
}

export const priceChangeSchema = z.object({
  variantId: z.string().min(1).max(40),
  marketId: z.string().min(1).max(40),
  price: z.string().max(20), // major units; "" removes the explicit price
  compare: z.string().max(20),
});
export const priceChangesSchema = z.array(priceChangeSchema).min(1).max(2000);
