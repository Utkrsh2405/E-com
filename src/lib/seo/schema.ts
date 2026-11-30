import { z } from "zod";

export type FormState = { error?: string; ok?: string; fieldErrors?: Record<string, string> } | undefined;

export const SEO_DEFAULTS_SLUG = "__seo-defaults";
export const ROBOTS_SLUG = "__robots";
export const MAX_JSONLD_BYTES = 20_000;
export const MAX_ROBOTS_BYTES = 10_000;

/** Site URL base (no trailing slash). */
export function siteUrl(): string {
  const raw = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  return raw.replace(/\/+$/, "");
}

const CONTROL = /[\u0000-\u001f\u007f]/;

/** Absolute https URL only (http allowed for localhost dev). Rejects javascript:, data:, etc. */
export function isSafeAbsoluteUrl(v: string): boolean {
  if (CONTROL.test(v) || v.length > 2048) return false;
  try {
    const u = new URL(v);
    if (u.protocol === "https:") return true;
    return u.protocol === "http:" && (u.hostname === "localhost" || u.hostname === "127.0.0.1");
  } catch {
    return false;
  }
}

/** Site-relative path ("/x"), not protocol-relative, no backslashes. */
export function isSafeRelativePath(v: string): boolean {
  return v.startsWith("/") && !v.startsWith("//") && !v.includes("\\") && !CONTROL.test(v) && !/\s/.test(v) && v.length <= 2048;
}

/** URL for images / canonical: https absolute or safe relative path. */
export function isSafeUrl(v: string): boolean {
  return isSafeRelativePath(v) || isSafeAbsoluteUrl(v);
}

const optionalText = (max: number) =>
  z.string().trim().max(max).transform((s) => (s === "" ? null : s));
const optionalUrl = z
  .string()
  .trim()
  .max(2048)
  .refine((s) => s === "" || isSafeUrl(s), "Must be an https URL or a /relative path")
  .transform((s) => (s === "" ? null : s));

export const seoDefaultsSchema = z.object({
  siteName: optionalText(120),
  defaultOgImage: optionalUrl,
  orgName: optionalText(120),
  orgLogo: optionalUrl,
  sameAs: z
    .string()
    .max(4000)
    .transform((s) => s.split(/\r?\n/).map((l) => l.trim()).filter(Boolean))
    .pipe(
      z
        .array(z.string().refine(isSafeAbsoluteUrl, "Each sameAs entry must be an https URL"))
        .max(20, "At most 20 sameAs URLs"),
    ),
});

export type SeoDefaults = {
  siteName: string | null;
  defaultOgImage: string | null;
  orgName: string | null;
  orgLogo: string | null;
  sameAs: string[];
};
export const EMPTY_SEO_DEFAULTS: SeoDefaults = { siteName: null, defaultOgImage: null, orgName: null, orgLogo: null, sameAs: [] };

const ROBOTS_LINE = /^(#.*|user-agent:.+|allow:.*|disallow:.*|sitemap:\s*https?:\/\/\S+|crawl-delay:\s*\d+(\.\d+)?|host:.+)$/i;
export const robotsSchema = z.object({
  body: z
    .string()
    .max(MAX_ROBOTS_BYTES)
    .transform((s) => s.replace(/\r\n/g, "\n").trim())
    .superRefine((s, ctx) => {
      s.split("\n").forEach((line, i) => {
        const l = line.trim();
        if (l && (CONTROL.test(l) || !ROBOTS_LINE.test(l))) {
          ctx.addIssue({ code: "custom", message: `Line ${i + 1} is not a valid robots.txt directive` });
        }
      });
    }),
});

export const DEFAULT_ROBOTS_BODY = [
  "User-agent: *",
  "Allow: /",
  "Disallow: /admin",
  "Disallow: /api",
  "Disallow: /cart",
  "Disallow: /checkout",
].join("\n");

// ---- Redirects ----
export const RESERVED_PREFIXES = ["/admin", "/api", "/_next"];

export function normalizePath(p: string): string {
  return p.length > 1 ? p.replace(/\/+$/, "") || "/" : p;
}

export const redirectSchema = z.object({
  id: z.string().max(64).optional(),
  fromPath: z
    .string()
    .trim()
    .max(500)
    .refine((s) => s.startsWith("/") && !s.startsWith("//"), 'Must start with a single "/"')
    .refine((s) => !/[\s?#\\]/.test(s) && !CONTROL.test(s), "No spaces, query strings, fragments or backslashes")
    .refine((s) => !RESERVED_PREFIXES.some((r) => s === r || s.startsWith(r + "/")), "Reserved path")
    .transform(normalizePath),
  toPath: z
    .string()
    .trim()
    .max(2048)
    .refine((s) => isSafeRelativePath(s) || (s.startsWith("https://") && isSafeAbsoluteUrl(s)), "Must be a /relative path or an https:// URL"),
  code: z.coerce.number().refine((n) => n === 301 || n === 302, "Code must be 301 or 302"),
});
