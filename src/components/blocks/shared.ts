import { z } from "zod";
import { THEME_TOKENS } from "@/lib/pages/theme-shared";
import { optionalUrlField } from "./safe";

/** zod helpers shared by all block schemas. */

export const HEX_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
export const ANCHOR_RE = /^[A-Za-z][A-Za-z0-9_-]{0,63}$/;

export const hexColorField = z.string().trim().regex(HEX_RE, "Use a hex color like #1a2b3c");

export const text = (max: number, d = "") => z.string().trim().max(max).default(d);

export const slugField = z
  .string()
  .trim()
  .max(128)
  .regex(/^[A-Za-z0-9_-]*$/, "Letters, numbers, - and _ only")
  .default("");

export const MAX_IMAGES = 12;
export const MAX_ITEMS = 12;

export const imageSchema = z.object({ url: optionalUrlField, alt: text(200) }).default({ url: "", alt: "" });
export type ImageValue = z.output<typeof imageSchema>;

export const linkSchema = z.object({ label: text(60), href: optionalUrlField }).default({ label: "", href: "" });
export type LinkValue = z.output<typeof linkSchema>;

export const imageListSchema = z
  .array(z.object({ url: optionalUrlField, alt: text(200), caption: text(200), href: optionalUrlField }))
  .max(MAX_IMAGES, `At most ${MAX_IMAGES} images`)
  .default([]);

/** Focal point (object-position) in percent. Default centre = the browser default for object-fit. */
export const focalPointSchema = z
  .object({ x: z.number().min(0).max(100).default(50), y: z.number().min(0).max(100).default(50) })
  .default({ x: 50, y: 50 });
export type FocalPoint = z.output<typeof focalPointSchema>;

/** Aspect ratios offered for images ("auto" = natural). */
export const ASPECT_RATIOS = ["1:1", "4:3", "3:2", "16:9", "21:9", "3:4", "9:16"] as const;
export const ASPECT_CSS: Record<string, string> = {
  "1:1": "1 / 1",
  "4:3": "4 / 3",
  "3:2": "3 / 2",
  "16:9": "16 / 9",
  "21:9": "21 / 9",
  "3:4": "3 / 4",
  "9:16": "9 / 16",
};

/* ---------- common style props ---------- */

export const PADDING_VALUES = ["auto", "none", "sm", "md", "lg", "xl"] as const;
export const BACKGROUND_PRESETS = ["none", "muted", "accent", "dark"] as const;

/** Either a hex color or a theme token name (primary|secondary|accent|background|text|muted). Resolved by style-css.resolveColor. */
export const colorOrToken = z
  .string()
  .trim()
  .refine((v) => HEX_RE.test(v) || (THEME_TOKENS as readonly string[]).includes(v), "Use a hex color or a theme color name");
/** Optional color-or-token ("" counts as unset). */
export const optColor = z.preprocess((v) => (v === "" || v === null ? undefined : v), colorOrToken.optional());

const px = (min: number, max: number) => z.number().int().min(min).max(max);
export const SPACING_KEYS = ["paddingTop", "paddingRight", "paddingBottom", "paddingLeft", "marginTop", "marginBottom"] as const;

export const spacingSchema = z.object({
  paddingTop: px(0, 400).optional(),
  paddingRight: px(0, 400).optional(),
  paddingBottom: px(0, 400).optional(),
  paddingLeft: px(0, 400).optional(),
  marginTop: px(-100, 400).optional(),
  marginBottom: px(-100, 400).optional(),
});
export type Spacing = z.output<typeof spacingSchema>;

export const POSITIONS_9 = ["top-left", "top", "top-right", "left", "center", "right", "bottom-left", "bottom", "bottom-right"] as const;
export const TEXT_ALIGNS = ["left", "center", "right"] as const;
export const SHADOWS = ["none", "sm", "md", "lg", "xl"] as const;
export const ANIMATIONS = ["none", "fade", "slide-up", "slide-left", "zoom"] as const;

export const backgroundObjectSchema = z.object({
  type: z.enum(["none", "color", "gradient", "image"]).default("none"),
  color: optColor,
  gradient: z
    .object({
      from: colorOrToken.default("#4f46e5"),
      to: colorOrToken.default("#9333ea"),
      via: optColor,
      angle: px(0, 360).default(135),
    })
    .optional(),
  image: z
    .object({
      url: optionalUrlField,
      alt: text(200),
      position: z.enum(POSITIONS_9).default("center"),
      size: z.enum(["cover", "contain", "auto"]).default("cover"),
      repeat: z.enum(["no-repeat", "repeat", "repeat-x", "repeat-y"]).default("no-repeat"),
      fixed: z.boolean().default(false),
    })
    .optional(),
  overlay: z.object({ color: hexColorField.default("#000000"), opacity: px(0, 90).default(0) }).optional(),
});
export type BackgroundObject = z.output<typeof backgroundObjectSchema>;

export const borderSchema = z.object({
  width: px(0, 12).default(1),
  style: z.enum(["solid", "dashed", "dotted"]).default("solid"),
  color: colorOrToken.default("#e5e5e5"),
  radius: z.union([px(0, 64), z.literal("full")]).default(0),
});

/**
 * Per-device overrides (tablet <= 1023px, mobile <= 639px).
 * `fontScale` is a percent applied as font-size on the block wrapper (em-based text follows it).
 */
export const deviceOverrideSchema = z.object({
  spacing: spacingSchema.optional(),
  textAlign: z.enum(TEXT_ALIGNS).optional(),
  hide: z.boolean().optional(),
  columns: px(1, 4).optional(),
  fontScale: px(50, 200).optional(),
  gap: px(0, 120).optional(),
});
export type DeviceOverride = z.output<typeof deviceOverrideSchema>;

export const animationSchema = z.object({
  type: z.enum(ANIMATIONS).default("none"),
  duration: px(100, 1500).default(600),
  delay: px(0, 1000).default(0),
  once: z.boolean().default(true),
});

export const styleSchema = z.object({
  /* v1 keys (kept; same meaning) */
  paddingY: z.enum(PADDING_VALUES).default("auto"),
  background: z.union([z.enum(BACKGROUND_PRESETS), hexColorField, backgroundObjectSchema]).default("none"),
  textAlign: z.enum(TEXT_ALIGNS).default("left"),
  width: z.enum(["contained", "wide", "full"]).default("contained"),
  anchorId: z
    .string()
    .trim()
    .max(64)
    .refine((v) => v === "" || ANCHOR_RE.test(v), "Start with a letter; letters, numbers, - and _ only")
    .default(""),
  hideOnMobile: z.boolean().default(false),
  hideOnDesktop: z.boolean().default(false),
  /* v2 keys (all optional: absent = no output) */
  spacing: spacingSchema.optional(),
  responsive: z.object({ tablet: deviceOverrideSchema.optional(), mobile: deviceOverrideSchema.optional() }).optional(),
  textColor: optColor,
  border: borderSchema.optional(),
  shadow: z.enum(SHADOWS).optional(),
  opacity: px(10, 100).optional(),
  minHeight: z.union([px(0, 1200), z.literal("screen")]).optional(),
  verticalAlign: z.enum(["top", "center", "bottom"]).optional(),
  maxWidth: z.union([px(320, 1920), z.literal("none")]).optional(),
  animation: animationSchema.optional(),
});
export type StyleProps = z.output<typeof styleSchema>;

type Obj = Record<string, unknown>;
export const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);

/**
 * Builds a block props schema: adds the optional shared `style` object and runs an optional
 * legacy-shape migration on a shallow copy of the input before validating.
 */
export function blockSchema<S extends z.ZodRawShape>(shape: S, migrate?: (o: Obj) => void) {
  const obj = z.object({ ...shape, style: styleSchema.optional() });
  return z.preprocess((raw) => {
    const o: Obj = isObj(raw) ? { ...raw } : {};
    migrate?.(o);
    return o;
  }, obj);
}

/** Legacy flat `imageUrl`/`imageAlt` -> `{url, alt}` image object. */
export function migrateImage(o: Obj, urlKey: string, altKey: string | null, newKey: string) {
  if (o[newKey] !== undefined) return;
  if (o[urlKey] === undefined && (altKey === null || o[altKey] === undefined)) return;
  o[newKey] = { url: o[urlKey] ?? "", alt: altKey ? (o[altKey] ?? "") : "" };
}

/** Legacy flat `ctaLabel`/`ctaHref` -> `{label, href}` link object. */
export function migrateLink(o: Obj, labelKey: string, hrefKey: string, newKey: string) {
  if (o[newKey] !== undefined) return;
  if (o[labelKey] === undefined && o[hrefKey] === undefined) return;
  o[newKey] = { label: o[labelKey] ?? "", href: o[hrefKey] ?? "" };
}

/** Pick readable foreground for a custom hex background. */
export function isDarkHex(hex: string): boolean {
  let h = hex.slice(1);
  if (h.length === 3) h = h.replace(/./g, (c) => c + c);
  const n = parseInt(h, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b < 140;
}
