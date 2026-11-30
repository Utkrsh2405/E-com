import { z } from "zod";

/** Sitemap generator settings (StoreSetting 'sitemap-config'). Pure module. */
export const SITEMAP_KEY = "sitemap-config";
export const SITEMAP_URL_LIMIT = 50_000;

export const CHANGEFREQS = ["always", "hourly", "daily", "weekly", "monthly", "yearly", "never"] as const;
export type ChangeFreq = (typeof CHANGEFREQS)[number];
export const SITEMAP_TYPES = ["home", "products", "collections", "blog", "pages"] as const;
export type SitemapType = (typeof SITEMAP_TYPES)[number];

const freq = z.enum(CHANGEFREQS);
const prio = z.number().min(0).max(1).transform((n) => Math.round(n * 10) / 10);
const typeRecord = <T extends z.ZodType>(t: T) => z.strictObject(Object.fromEntries(SITEMAP_TYPES.map((k) => [k, t])) as Record<SitemapType, T>);

/** Exclusion pattern: a "/path" with optional "*" wildcards (any characters). */
export const patternSchema = z
  .string()
  .trim()
  .min(1)
  .max(200)
  .refine((s) => s.startsWith("/"), 'Must start with "/"')
  .refine((s) => !/[\s\u0000-\u001f\u007f\\?#]/.test(s), "No spaces, query strings or fragments")
  .refine((s) => (s.match(/\*/g)?.length ?? 0) <= 5, "At most 5 wildcards");

const pathOrUrl = z
  .string()
  .trim()
  .min(1)
  .max(2048)
  .refine((s) => !/[\s\u0000-\u001f\u007f\\<>"]/.test(s), "Invalid characters")
  .refine((s) => (s.startsWith("/") && !s.startsWith("//")) || s.startsWith("https://"), 'Use a "/path" or an https:// URL on this site');

export const sitemapConfigSchema = z.strictObject({
  include: typeRecord(z.boolean()),
  changefreq: typeRecord(freq),
  priority: typeRecord(prio),
  excludePatterns: z.array(patternSchema).max(100),
  extraUrls: z.array(z.strictObject({ url: pathOrUrl, changefreq: freq, priority: prio })).max(200),
  imageSitemap: z.boolean(),
  lastModSource: z.enum(["updatedAt", "none", "now"]),
  splitSize: z.number().int().min(500).max(SITEMAP_URL_LIMIT),
  indexNow: z.strictObject({
    key: z
      .string()
      .trim()
      .refine((s) => s === "" || /^[A-Za-z0-9-]{8,128}$/.test(s), "Key must be 8-128 letters, digits or dashes"),
    lastSubmittedAt: z.string().max(40).nullable(),
    lastStatus: z.string().max(200),
  }),
});
export type SitemapConfig = z.infer<typeof sitemapConfigSchema>;

export const DEFAULT_SITEMAP_CONFIG: SitemapConfig = {
  include: { home: true, products: true, collections: true, blog: true, pages: true },
  changefreq: { home: "daily", products: "weekly", collections: "weekly", blog: "monthly", pages: "monthly" },
  priority: { home: 1, products: 0.8, collections: 0.7, blog: 0.6, pages: 0.5 },
  excludePatterns: [],
  extraUrls: [],
  imageSitemap: false,
  lastModSource: "updatedAt",
  splitSize: 5000,
  indexNow: { key: "", lastSubmittedAt: null, lastStatus: "" },
};

export function parseSitemapConfig(v: unknown): SitemapConfig {
  const r = sitemapConfigSchema.safeParse(v);
  return r.success ? r.data : DEFAULT_SITEMAP_CONFIG;
}

/** Random IndexNow key (32 hex chars). */
export function generateIndexNowKey(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
