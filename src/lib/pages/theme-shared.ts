import { z } from "zod";

/**
 * Pure (client + server safe) theme definitions: schema, defaults, token names and the CSS-variable generator.
 * Storage / caching lives in theme.ts, the server action in theme-actions.ts.
 */

export const THEME_SLUG = "__theme-settings";
export const THEME_TOKENS = ["primary", "secondary", "accent", "background", "text", "muted"] as const;
export type ThemeToken = (typeof THEME_TOKENS)[number];

const HEX = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const hex = (d: string) => z.string().trim().regex(HEX, "Use a hex color like #1a2b3c").default(d);

/** Fixed font stacks (no quotes / angle brackets / ampersands so they are safe to emit in a style element). */
export const FONT_STACKS = {
  inherit: "inherit",
  "system-sans": "system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif",
  georgia: "Georgia, Times New Roman, serif",
  times: "Times New Roman, Times, serif",
  palatino: "Palatino Linotype, Book Antiqua, Palatino, serif",
  verdana: "Verdana, Geneva, sans-serif",
  trebuchet: "Trebuchet MS, Helvetica, sans-serif",
  mono: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
  fraunces: "var(--font-fraunces,Georgia), Georgia, serif",
  playfair: "var(--font-playfair,Georgia), Georgia, serif",
  bricolage: "var(--font-bricolage,system-ui), system-ui, sans-serif",
  space: "var(--font-space,system-ui), system-ui, sans-serif",
  outfit: "var(--font-outfit,system-ui), system-ui, sans-serif",
  nunito: "var(--font-nunito,system-ui), system-ui, sans-serif",
} as const;
export type FontKey = keyof typeof FONT_STACKS;
export const FONT_KEYS = Object.keys(FONT_STACKS) as FontKey[];
export const FONT_LABELS: Record<FontKey, string> = {
  inherit: "Site default",
  "system-sans": "System sans-serif",
  georgia: "Georgia (serif)",
  times: "Times New Roman (serif)",
  palatino: "Palatino (serif)",
  verdana: "Verdana (sans-serif)",
  trebuchet: "Trebuchet (sans-serif)",
  mono: "Monospace",
  fraunces: "Fraunces (soft serif)",
  playfair: "Playfair (elegant serif)",
  bricolage: "Bricolage (characterful sans)",
  space: "Space Grotesk (technical sans)",
  outfit: "Outfit (geometric sans)",
  nunito: "Nunito (friendly, rounded)",
};

export const BUTTON_STYLES = ["square", "rounded", "pill"] as const;

const int = (min: number, max: number, d: number) => z.coerce.number().int().min(min).max(max).default(d);
const fontEnum = z.enum(FONT_KEYS as [FontKey, ...FontKey[]]);

export const themeSchema = z.object({
  colors: z
    .object({
      primary: hex("#0f5c4d"),
      secondary: hex("#171717"),
      accent: hex("#f59e0b"),
      background: hex("#ffffff"),
      text: hex("#171717"),
      muted: hex("#f5f5f5"),
    })
    .default({ primary: "#0f5c4d", secondary: "#171717", accent: "#f59e0b", background: "#ffffff", text: "#171717", muted: "#f5f5f5" }),
  fonts: z
    .object({ heading: fontEnum.default("inherit"), body: fontEnum.default("inherit") })
    .default({ heading: "inherit", body: "inherit" }),
  radius: int(0, 24, 8),
  containerWidth: int(960, 1600, 1152),
  buttonStyle: z.enum(BUTTON_STYLES).default("rounded"),
  baseFontSize: int(14, 20, 16),
  spacingScale: int(80, 140, 100),
});
export type ThemeSettings = z.output<typeof themeSchema>;

export const DEFAULT_THEME: ThemeSettings = themeSchema.parse({});
export const DEFAULT_COLORS: Record<ThemeToken, string> = DEFAULT_THEME.colors;

/** Strict validation for the server action (rejects bad input). */
export function validateTheme(input: unknown): { ok: true; theme: ThemeSettings } | { ok: false; error: string } {
  const r = themeSchema.safeParse(input);
  if (!r.success) {
    const i = r.error.issues[0];
    return { ok: false, error: i ? `${i.path.join(".") || "theme"}: ${i.message}` : "Invalid theme" };
  }
  return { ok: true, theme: r.data };
}

function pick<T>(schema: z.ZodType<T>, v: unknown, d: T): T {
  const r = schema.safeParse(v);
  return r.success ? r.data : d;
}

/** Lenient read of stored JSON: any invalid field falls back to its default, never throws. */
export function parseTheme(raw: unknown): ThemeSettings {
  const rec = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
  const o = rec(raw);
  const colors = rec(o.colors);
  const fonts = rec(o.fonts);
  const d = DEFAULT_THEME;
  const hexS = z.string().trim().regex(HEX);
  const col = (k: ThemeToken) => pick(hexS, colors[k], d.colors[k]);
  const font = (k: "heading" | "body") => pick(fontEnum, fonts[k], d.fonts[k]);
  return {
    colors: { primary: col("primary"), secondary: col("secondary"), accent: col("accent"), background: col("background"), text: col("text"), muted: col("muted") },
    fonts: { heading: font("heading"), body: font("body") },
    radius: pick(z.coerce.number().int().min(0).max(24), o.radius, d.radius),
    containerWidth: pick(z.coerce.number().int().min(960).max(1600), o.containerWidth, d.containerWidth),
    buttonStyle: pick(z.enum(BUTTON_STYLES), o.buttonStyle, d.buttonStyle),
    baseFontSize: pick(z.coerce.number().int().min(14).max(20), o.baseFontSize, d.baseFontSize),
    spacingScale: pick(z.coerce.number().int().min(80).max(140), o.spacingScale, d.spacingScale),
  };
}

const clampInt = (n: unknown, min: number, max: number, d: number) => {
  const v = typeof n === "number" && Number.isFinite(n) ? Math.round(n) : d;
  return Math.min(max, Math.max(min, v));
};
const safeHex = (v: unknown, d: string) => (typeof v === "string" && HEX.test(v) ? v.toLowerCase() : d);

/**
 * CSS for the theme variables. Built only from validated hex strings, clamped integers and the fixed font table,
 * so the result contains no characters outside [A-Za-z0-9#.,:;{}()%\s-] (nothing an HTML serializer would escape).
 */
export function themeCss(t: ThemeSettings = DEFAULT_THEME): string {
  const c = t.colors;
  const radius = clampInt(t.radius, 0, 24, 8);
  const btn = t.buttonStyle === "square" ? "0px" : t.buttonStyle === "pill" ? "9999px" : `${radius}px`;
  const stack = (k: string) => (Object.hasOwn(FONT_STACKS, k) ? FONT_STACKS[k as FontKey] : "inherit");
  const vars = [
    ...THEME_TOKENS.map((k) => `--theme-${k}:${safeHex(c[k], DEFAULT_COLORS[k])}`),
    `--theme-font-heading:${stack(t.fonts.heading)}`,
    `--theme-font-body:${stack(t.fonts.body)}`,
    `--theme-radius:${radius}px`,
    `--theme-btn-radius:${btn}`,
    `--theme-container:${clampInt(t.containerWidth, 960, 1600, 1152)}px`,
    `--theme-font-size:${clampInt(t.baseFontSize, 14, 20, 16)}px`,
    `--theme-space:${clampInt(t.spacingScale, 80, 140, 100) / 100}`,
  ];
  return (
    `:root{${vars.join(";")}}` +
    `.theme-root{font-family:var(--theme-font-body);font-size:var(--theme-font-size)}` +
    `.theme-root h1,.theme-root h2,.theme-root h3,.theme-root h4,.theme-root h5,.theme-root h6{font-family:var(--theme-font-heading)}`
  );
}
