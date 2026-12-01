import { z } from "zod";
import { isSafeUrl } from "@/lib/blog/schema";

export const STORE_PROFILE_KEY = "store-profile";
export const CHECKOUT_CONFIG_KEY = "checkout-config";

/** Empty string -> undefined so blank form fields mean "not set". */
const blank = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);
const text = (max: number) => z.preprocess(blank, z.string().trim().max(max).optional());
/** https URL or same-site path (no javascript:, data:, protocol-relative). */
const url = z.preprocess(blank, z.string().trim().max(2048).refine((u) => isSafeUrl(u) && !u.startsWith("mailto:") && !u.startsWith("#"), "Must be an https:// URL or a /path").optional());
const httpsOnly = z.preprocess(blank, z.string().trim().max(2048).refine((u) => /^https:\/\//i.test(u) && isSafeUrl(u), "Must be an https:// URL").optional());

export const TIMEZONES = ["Asia/Kolkata", "UTC", "Asia/Dubai", "Asia/Singapore", "Asia/Tokyo", "Europe/London", "Europe/Berlin", "America/New_York", "America/Chicago", "America/Los_Angeles", "Australia/Sydney"] as const;

export const storeProfileSchema = z.object({
  name: z.string().trim().min(1, "Store name is required").max(120),
  legalName: text(160),
  email: z.preprocess(blank, z.string().trim().toLowerCase().email().max(254).optional()),
  phone: z.preprocess(blank, z.string().trim().regex(/^[+\d][\d\s()-]{5,19}$/, "Enter a valid phone number").optional()),
  address: z.object({
    line1: text(200),
    line2: text(200),
    city: text(100),
    state: text(100),
    postalCode: text(20),
    country: z.preprocess(blank, z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/, "Use a 2-letter country code").optional()),
  }),
  taxId: text(40), // GSTIN / VAT / EIN
  logoUrl: url,
  faviconUrl: url,
  timezone: z.string().trim().min(1).max(64).refine((tz) => {
    try {
      new Intl.DateTimeFormat("en", { timeZone: tz });
      return true;
    } catch {
      return false;
    }
  }, "Unknown timezone"),
  weightUnit: z.enum(["g", "kg", "lb", "oz"]),
  orderPrefix: z.string().trim().max(8).regex(/^[A-Za-z0-9#-]*$/, "Letters, digits, # and dashes only"),
  social: z.object({
    instagram: httpsOnly,
    facebook: httpsOnly,
    x: httpsOnly,
    youtube: httpsOnly,
    tiktok: httpsOnly,
    linkedin: httpsOnly,
    pinterest: httpsOnly,
  }),
  policies: z.object({
    refund: url,
    privacy: url,
    terms: url,
    shipping: url,
  }),
});
export type StoreProfile = z.infer<typeof storeProfileSchema>;

export const DEFAULT_STORE_PROFILE: StoreProfile = {
  name: "My Store",
  address: {},
  timezone: "Asia/Kolkata",
  weightUnit: "g",
  orderPrefix: "#",
  social: {},
  policies: {},
};

export const checkoutConfigSchema = z.object({
  guestCheckout: z.boolean(),
  requirePhone: z.boolean(),
  orderNote: z.boolean(),
  lowStockThreshold: z.number().int().min(0).max(100000),
  returnWindowDays: z.number().int().min(0).max(365),
  /** Max order total (minor units) payable by cash on delivery; 0 = COD disabled. null = no cap. */
  codMaxPaise: z.number().int().min(0).max(1_000_000_000).nullable(),
});
export type CheckoutConfig = z.infer<typeof checkoutConfigSchema>;

export const DEFAULT_CHECKOUT_CONFIG: CheckoutConfig = {
  guestCheckout: true,
  requirePhone: true,
  orderNote: false,
  lowStockThreshold: 5,
  returnWindowDays: 7,
  codMaxPaise: null,
};

/** Tolerant parsers for stored JSON: invalid -> defaults, never throws. */
export function parseStoreProfile(v: unknown): StoreProfile {
  const r = storeProfileSchema.safeParse(v);
  return r.success ? r.data : DEFAULT_STORE_PROFILE;
}
export function parseCheckoutConfig(v: unknown): CheckoutConfig {
  const r = checkoutConfigSchema.safeParse({ ...DEFAULT_CHECKOUT_CONFIG, ...(v && typeof v === "object" ? v : {}) });
  return r.success ? r.data : DEFAULT_CHECKOUT_CONFIG;
}
