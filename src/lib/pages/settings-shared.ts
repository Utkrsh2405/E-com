import { z } from "zod";
import { optionalUrlField } from "@/components/blocks/safe";

/**
 * Per-page SEO / social settings (pure, client + server safe).
 *
 * Storage decision: one PageLayout row per page with type CUSTOM_PAGE and slug `__pagemeta__<key>`, keyed by the PAGE SLUG
 * (HOME uses the key "@home", which can never be a valid page slug), templateId "pagemeta", jsonBlocks = the settings object.
 * Keyed by slug (not id) so the public renderer can look it up without an id. "__"-prefixed slugs are system rows:
 * they are hidden from the page list, the editor and the sitemap.
 */
export const PAGE_META_PREFIX = "__pagemeta__";
export const HOME_META_KEY = "@home";

export const TITLE_RECOMMENDED = 60;
export const DESCRIPTION_RECOMMENDED = 160;

export const metaRowSlug = (pageSlug: string | null) => `${PAGE_META_PREFIX}${pageSlug ?? HOME_META_KEY}`;

/** Single-line plain text: control characters become spaces, whitespace collapses. Never HTML (it is rendered by React / Next metadata, which escape it). */
const plain = (max: number) =>
  z.preprocess(
    (v) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim() : v),
    z.string().max(max, `At most ${max} characters`),
  );

export const pageSettingsSchema = z.object({
  title: plain(120).default(""),
  description: plain(320).default(""),
  ogImage: optionalUrlField,
  noindex: z.boolean().default(false),
});
export type PageSettings = z.output<typeof pageSettingsSchema>;
export const DEFAULT_PAGE_SETTINGS: PageSettings = { title: "", description: "", ogImage: "", noindex: false };

/** Strict parse for the server action. */
export function validatePageSettings(input: unknown): { ok: true; settings: PageSettings } | { ok: false; error: string } {
  const r = pageSettingsSchema.safeParse(input);
  if (!r.success) {
    const i = r.error.issues[0];
    return { ok: false, error: i ? `${i.path.join(".") || "settings"}: ${i.message}` : "Invalid settings" };
  }
  return { ok: true, settings: r.data };
}

/** Lenient read of stored JSON: each invalid field falls back to its default. */
export function parsePageSettings(raw: unknown): PageSettings {
  const o = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const pick = <T>(schema: z.ZodType<T>, v: unknown, d: T): T => {
    const r = schema.safeParse(v);
    return r.success ? r.data : d;
  };
  return {
    title: pick(pageSettingsSchema.shape.title, o.title, ""),
    description: pick(pageSettingsSchema.shape.description, o.description, ""),
    ogImage: pick(pageSettingsSchema.shape.ogImage, o.ogImage, ""),
    noindex: o.noindex === true,
  };
}
