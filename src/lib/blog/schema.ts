import { z } from "zod";

export type FormState = { error?: string; fieldErrors?: Record<string, string>; ok?: boolean } | undefined;

export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const isValidSlug = (s: string) => s.length <= 100 && SLUG_RE.test(s);

export function slugify(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100)
    .replace(/-+$/, "");
}

/**
 * Allow only same-site relative paths, in-page anchors, https URLs and mailto.
 * Rejects javascript:, data:, protocol-relative (//), backslash tricks, whitespace and control characters.
 */
export function isSafeUrl(raw: string): boolean {
  const u = raw.trim();
  if (!u || u.length > 2048) return false;
  if (/[\u0000-\u001f\u007f\s\\]/.test(u)) return false;
  if (u.startsWith("/")) return !u.startsWith("//");
  if (u.startsWith("#")) return true;
  if (/^https:\/\//i.test(u)) {
    try {
      const url = new URL(u);
      return url.protocol === "https:" && !url.username && !url.password;
    } catch {
      return false;
    }
  }
  return /^mailto:[^\s@]+@[^\s@]+$/i.test(u);
}

export const BLOG_STATUSES = ["DRAFT", "SCHEDULED", "PUBLISHED"] as const;
export type BlogStatusValue = (typeof BLOG_STATUSES)[number];

export const LIMITS = {
  title: 200,
  excerpt: 400,
  alt: 200,
  author: 100,
  category: 60,
  tag: 40,
  maxTags: 15,
  keyword: 60,
  maxKeywords: 15,
  seoTitle: 120,
  seoDescription: 320,
  url: 2048,
  body: 100_000,
} as const;

/** Accepts an array or a comma/newline separated string; trims, drops empties, dedupes case-insensitively. */
export function normalizeList(input: unknown, opts: { lower?: boolean } = {}): string[] {
  const raw = Array.isArray(input) ? input.map(String) : typeof input === "string" ? input.split(/[,\n]/) : [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const r of raw) {
    let v = r.replace(/\s+/g, " ").trim();
    if (opts.lower) v = v.toLowerCase();
    const k = v.toLowerCase();
    if (!v || seen.has(k)) continue;
    seen.add(k);
    out.push(v);
  }
  return out;
}

const optText = (max: number, label: string) =>
  z.preprocess(
    (v) => (typeof v === "string" ? v.trim() : v),
    z
      .string()
      .max(max, `${label} must be at most ${max} characters`)
      .optional()
      .transform((v) => (v ? v : null)),
  );

const optUrl = (label: string) =>
  z.preprocess(
    (v) => (typeof v === "string" ? v.trim() : v),
    z
      .string()
      .max(LIMITS.url)
      .optional()
      .refine((v) => !v || (isSafeUrl(v) && !v.startsWith("mailto:") && !v.startsWith("#")), `${label} must be a relative path or https URL`)
      .transform((v) => (v ? v : null)),
  );

const list = (max: number, itemMax: number, label: string, lower = false) =>
  z
    .preprocess((v) => normalizeList(v, { lower }), z.array(z.string().max(itemMax, `Each ${label} must be at most ${itemMax} characters`)))
    .refine((a) => a.length <= max, `At most ${max} ${label}s`);

export const blogPostSchema = z
  .object({
    id: z.string().min(1).max(64).optional(),
    title: z.string().trim().min(1, "Title is required").max(LIMITS.title),
    slug: z.string().trim().max(100).optional().default(""),
    body: z.string().max(LIMITS.body, "Body is too long"),
    excerpt: optText(LIMITS.excerpt, "Excerpt"),
    featuredImage: optUrl("Featured image"),
    featuredImageAlt: optText(LIMITS.alt, "Alt text"),
    authorName: optText(LIMITS.author, "Author"),
    category: optText(LIMITS.category, "Category"),
    tags: list(LIMITS.maxTags, LIMITS.tag, "tag"),
    status: z.enum(BLOG_STATUSES).default("DRAFT"),
    /** ISO string / Date for the scheduled or backdated publish time. */
    publishAt: z.preprocess(
      (v) => (v === "" || v === null || v === undefined ? undefined : v instanceof Date ? v : typeof v === "string" ? new Date(v) : v),
      z.date({ error: "Invalid date" }).optional(),
    ),
    seoTitle: optText(LIMITS.seoTitle, "SEO title"),
    seoDescription: optText(LIMITS.seoDescription, "Meta description"),
    seoKeywords: list(LIMITS.maxKeywords, LIMITS.keyword, "keyword", true),
    canonicalUrl: optUrl("Canonical URL"),
    ogImage: optUrl("Social image"),
    noindex: z.boolean().default(false),
  })
  .superRefine((d, ctx) => {
    if (d.status === "SCHEDULED") {
      if (!d.publishAt) ctx.addIssue({ code: "custom", path: ["publishAt"], message: "Choose a publish date and time" });
      else if (d.publishAt.getTime() <= Date.now()) ctx.addIssue({ code: "custom", path: ["publishAt"], message: "Scheduled time must be in the future" });
    }
    if (d.featuredImageAlt && !d.featuredImage) ctx.addIssue({ code: "custom", path: ["featuredImage"], message: "Add a featured image for the alt text" });
  });
export type BlogPostInput = z.infer<typeof blogPostSchema>;

export const bulkIdsSchema = z.array(z.string().min(1).max(64)).min(1).max(200);
