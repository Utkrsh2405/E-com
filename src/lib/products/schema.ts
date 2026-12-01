import { z } from "zod";
import { isSafeUrl } from "@/components/blocks/safe";
import { MAX_TAGS, MAX_TAG_LENGTH } from "./tags";
import { MAX_OPTIONS, MAX_OPTION_VALUES, MAX_VARIANTS } from "./variants";

export const TEMPLATE_IDS = ["default", "sticky-gallery", "full-bleed-hero", "split-screen"] as const;
export const STATUSES = ["DRAFT", "ACTIVE", "ARCHIVED"] as const;
export const METAFIELD_TYPES = ["text", "number", "url", "boolean", "date"] as const;
export const MAX_METAFIELDS = 30;
export const MAX_MEDIA = 50;

export function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || "product"
  );
}

/** "499.50" -> 49950. Returns null if not a valid non-negative rupee amount. */
export function rupeesToPaise(input: string): number | null {
  const s = input.trim();
  // max 9,999,999.99 rupees = 999,999,999 paise, safely inside Postgres Int (2^31-1)
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(s)) return null;
  return Math.round(Number(s) * 100);
}

export function paiseToRupees(p: number | null | undefined): string {
  return p == null ? "" : (p / 100).toFixed(2);
}

const money = z.string().trim().refine((v) => rupeesToPaise(v) !== null, "Invalid amount (e.g. 499.50)");
const optMoney = z.string().trim().refine((v) => v === "" || rupeesToPaise(v) !== null, "Invalid amount (e.g. 499.50)").default("");
const optInt = (max: number) =>
  z.string().trim().refine((v) => v === "" || (/^\d{1,9}$/.test(v) && Number(v) <= max), `Whole number up to ${max}`).default("");
const text = (max: number) => z.string().trim().max(max).default("");
const cuid = z.string().min(1).max(64);

export const variantSchema = z.object({
  id: cuid.optional(),
  key: z.string().max(64).optional(),
  sku: z.string().trim().min(1, "SKU required").max(64).regex(/^[\w.\-/ ]+$/, "Letters, numbers, - _ . / only"),
  price: money,
  compare: optMoney,
  cost: optMoney,
  stock: z.coerce.number().int().min(0).max(1_000_000),
  /** Stock as loaded into the form; saves apply only the delta so live sales/restocks are never overwritten. */
  stockOrig: z.coerce.number().int().min(0).max(1_000_000).optional(),
  barcode: text(64),
  weight: optInt(10_000_000),
  option1: text(40),
  option2: text(40),
  option3: text(40),
  allowBackorder: z.boolean().default(false),
  imageMediaId: cuid.nullable().optional(),
  /** marketId -> explicit price in the market currency (major units string) */
  market: z.record(cuid, z.object({ price: optMoney, compare: optMoney })).default({}),
});

export const metafieldSchema = z.object({
  key: z.string().trim().toLowerCase().regex(/^[a-z0-9_]{1,40}$/, "Key: a-z, 0-9, _ (max 40)"),
  label: text(60),
  type: z.enum(METAFIELD_TYPES),
  value: z.string().trim().max(2000),
});

export const optionSchema = z.object({
  name: z.string().trim().min(1).max(30),
  values: z.array(z.string().trim().min(1).max(40)).min(1).max(MAX_OPTION_VALUES),
});

export const productSchema = z.object({
  id: cuid.optional(),
  title: z.string().trim().min(1, "Title required").max(200),
  slug: z.string().trim().max(100).default(""),
  description: z.string().trim().max(20000).default(""),
  status: z.enum(STATUSES),
  templateId: z.enum(TEMPLATE_IDS),
  publishedAt: z.string().trim().max(40).default(""),
  vendor: text(100),
  productType: text(100),
  tags: z.array(z.string().max(MAX_TAG_LENGTH * 3)).max(MAX_TAGS * 2).default([]),
  collectionIds: z.array(cuid).max(100).default([]),
  pid: z.string().trim().max(40).regex(/^[\w.\-/]*$/, "Letters, numbers, - _ . / only").default(""),
  hsnCode: z.string().trim().max(16).regex(/^[0-9A-Za-z]*$/, "Digits/letters only").default(""),
  weight: optInt(10_000_000),
  requiresShipping: z.boolean().default(true),
  trackInventory: z.boolean().default(true),
  options: z.array(optionSchema).max(MAX_OPTIONS).default([]),
  media: z.array(z.object({ mediaId: cuid, alt: text(500) })).max(MAX_MEDIA).default([]),
  seoTitle: text(120),
  seoDescription: text(320),
  metafields: z.array(metafieldSchema).max(MAX_METAFIELDS).default([]),
  variants: z.array(variantSchema).min(1, "At least one variant required").max(MAX_VARIANTS),
});

export type ProductInput = z.infer<typeof productSchema>;
export type FormState = { error?: string; fieldErrors?: Record<string, string> } | undefined;

/** Validate a metafield value against its type; returns error message or null. */
export function validateMetafieldValue(type: (typeof METAFIELD_TYPES)[number], value: string): string | null {
  switch (type) {
    case "number": return value !== "" && Number.isFinite(Number(value)) ? null : "Must be a number";
    case "url": return isSafeUrl(value) ? null : "Must be an https:// URL or a /path";
    case "boolean": return value === "true" || value === "false" ? null : "Must be true or false";
    case "date": return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) ? null : "Must be a date (YYYY-MM-DD)";
    default: return null;
  }
}

/** Parse a datetime-local / ISO string into a Date, or null when blank/invalid. */
export function parsePublishedAt(s: string): Date | null {
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}
