import { z } from "zod";
import { getSetting } from "@/lib/settings/store";

export const MARKETING_CONFIG_KEY = "marketing-config";

const text = (max: number) => z.string().trim().max(max);
// Only same-site relative paths or http(s) URLs may be linked from a bar.
const link = z
  .string()
  .trim()
  .max(300)
  .refine((v) => v === "" || (/^\/(?!\/)/.test(v) && !/[\s\\]/.test(v)) || /^https?:\/\/[^\s]+$/i.test(v), "Use a /relative path or an https:// URL");
const code = z
  .string()
  .trim()
  .toUpperCase()
  .max(40)
  .refine((v) => v === "" || /^[A-Z0-9][A-Z0-9_-]{2,39}$/.test(v), "Letters, digits, - and _ only");

export const marketingConfigSchema = z.object({
  popup: z.object({
    enabled: z.boolean().default(false),
    trigger: z.enum(["exit", "timed", "both"]).default("both"),
    delaySec: z.number().int().min(3).max(300).default(20),
    title: text(80).default("Get 10% off your first order"),
    body: text(240).default("Join our list for early access to new arrivals and private offers."),
    buttonLabel: text(30).default("Subscribe"),
    successMessage: text(160).default("You are in! Check your inbox soon."),
    incentiveCode: code.default(""),
    frequencyDays: z.number().int().min(1).max(365).default(7),
    homeOnly: z.boolean().default(false),
    showOnMobile: z.boolean().default(true),
  }).prefault({}),
  freeShippingBar: z.object({
    enabled: z.boolean().default(false),
    /** Threshold in minor units of `currency` (the bar only shows when the cart is in this currency). */
    thresholdPaise: z.number().int().min(0).max(100_000_000).default(99900),
    currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/).default("INR"),
    progressText: text(120).default("Add {amount} more for free shipping"),
    doneText: text(120).default("You unlocked free shipping!"),
    emptyText: text(120).default("Free shipping on orders over {threshold}"),
  }).prefault({}),
  reminderBar: z.object({
    enabled: z.boolean().default(false),
    text: text(160).default("Use code {code} at checkout"),
    code: code.default(""),
    href: link.default(""),
    dismissible: z.boolean().default(true),
  }).prefault({}),
});
export type MarketingConfig = z.infer<typeof marketingConfigSchema>;

export const DEFAULT_MARKETING_CONFIG: MarketingConfig = marketingConfigSchema.parse({});

export const parseMarketingConfig = (v: unknown): MarketingConfig => {
  const r = marketingConfigSchema.safeParse(v);
  return r.success ? r.data : DEFAULT_MARKETING_CONFIG;
};

export const getMarketingConfig = () => getSetting(MARKETING_CONFIG_KEY, parseMarketingConfig, DEFAULT_MARKETING_CONFIG);

export { fillTemplate, freeShippingProgress } from "./format";
