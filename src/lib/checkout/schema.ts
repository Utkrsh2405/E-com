import { z } from "zod";

const text = (max: number) => z.string().trim().max(max);

/** Phone rules per country: India keeps the strict 10-digit mobile rule; elsewhere 7-15 digits (E.164 length). */
export function normalizePhone(raw: string, country: string): string | null {
  const s = raw.replace(/[\s().-]/g, "");
  if (country === "IN") {
    const d = s.replace(/^(\+91|0091|91)(?=[6-9]\d{9}$)/, "");
    return /^[6-9]\d{9}$/.test(d) ? d : null;
  }
  return /^\+?\d{7,15}$/.test(s) ? s : null;
}

/** Postal rules per country: India 6 digits; US 5/9; GB/CA/others loose alnum 3-10. Some countries have none. */
export function validPostal(raw: string, country: string): boolean {
  const p = raw.trim();
  if (country === "IN") return /^[1-9]\d{5}$/.test(p);
  if (country === "US") return /^\d{5}(-\d{4})?$/.test(p);
  return /^[A-Za-z0-9][A-Za-z0-9 -]{1,9}[A-Za-z0-9]$/.test(p);
}

export const checkoutSchema = z
  .object({
    email: z.string().trim().toLowerCase().email("Enter a valid email").max(254),
    marketingConsent: z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean()),
    name: text(100).min(2, "Enter your full name"),
    phone: z.string().trim().min(1, "Enter your phone number").max(24),
    country: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/, "Choose a country"),
    line1: text(200).min(3, "Enter your address"),
    line2: text(200).optional().transform((v) => v || undefined),
    city: text(100).min(2, "Enter your city"),
    state: text(100).min(2, "Enter your state / region"),
    postalCode: z.string().trim().max(12),
    shippingRateId: z.string().trim().max(64).optional().transform((v) => v || undefined),
    paymentMethod: z.string().trim().min(1, "Choose a payment method").max(32),
    giftCode: z.string().trim().toUpperCase().max(40).optional().transform((v) => v || undefined),
    note: text(500).optional().transform((v) => v || undefined),
  })
  .superRefine((d, ctx) => {
    if (!normalizePhone(d.phone, d.country)) {
      ctx.addIssue({
        code: "custom",
        path: ["phone"],
        message: d.country === "IN" ? "Enter a valid 10-digit mobile number" : "Enter a valid phone number (7-15 digits)",
      });
    }
    if (!validPostal(d.postalCode, d.country)) {
      ctx.addIssue({ code: "custom", path: ["postalCode"], message: d.country === "IN" ? "Enter a valid 6-digit pincode" : "Enter a valid postal code" });
    }
  });
export type CheckoutInput = z.infer<typeof checkoutSchema>;

/** Input for the live quote (no PII beyond what pricing needs). */
export const quoteSchema = z.object({
  // Optional: a first-time visitor has not chosen a country yet. priceCheckout then uses the visitor's detected market
  // (cookie / geo header / language / primary market) instead of rejecting the request.
  country: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/).optional(),
  state: text(100).optional(),
  postalCode: text(12).optional(),
  shippingRateId: z.string().trim().max(64).optional(),
  paymentMethod: z.string().trim().max(32).optional(),
  giftCode: z.string().trim().toUpperCase().max(40).optional(),
  email: z.string().trim().toLowerCase().max(254).optional(),
});
export type QuoteInput = z.infer<typeof quoteSchema>;

export const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content"] as const;

/** Parses the hidden utm JSON field; returns undefined when absent/invalid. Only whitelisted keys, short values. */
export function parseUtm(raw: FormDataEntryValue | null): Record<string, string> | undefined {
  if (typeof raw !== "string" || !raw || raw.length > 2000) return undefined;
  try {
    const obj = z.record(z.string(), z.string().max(200)).parse(JSON.parse(raw));
    const out: Record<string, string> = {};
    for (const k of UTM_KEYS) if (obj[k]) out[k] = obj[k];
    return Object.keys(out).length ? out : undefined;
  } catch {
    return undefined;
  }
}
