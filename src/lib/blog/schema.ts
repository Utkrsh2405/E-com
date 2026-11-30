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
      return new URL(u).protocol === "https:";
    } catch {
      return false;
    }
  }
  return /^mailto:[^\s@]+@[^\s@]+$/i.test(u);
}

export const blogPostSchema = z.object({
  id: z.string().min(1).max(64).optional(),
  title: z.string().trim().min(1, "Title is required").max(200),
  slug: z.string().trim().max(100).optional().default(""),
  body: z.string().max(100_000, "Body is too long"),
  published: z.boolean(),
});
export type BlogPostInput = z.infer<typeof blogPostSchema>;
