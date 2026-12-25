import { DEFAULT_THEME, type ThemeSettings } from "./theme-shared";

/**
 * Carries the merchant's primary color into the shop pages the page builder does not draw (product, cart, checkout, account).
 * Colors are nudged lighter or darker until they pass WCAG contrast, in light and dark mode. Pure and unit-tested.
 */
type Rgb = [number, number, number];
const toRgb = (hex: string): Rgb => {
  const h = hex.length === 4 ? hex.slice(1).replace(/./g, (c) => c + c) : hex.slice(1);
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as Rgb;
};
/** Mix `amount` (0-1) of `b` into `a`. */
export const mixHex = (a: string, b: string, amount: number): string => {
  const [x, y] = [toRgb(a), toRgb(b)];
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * amount).toString(16).padStart(2, "0")).join("")}`;
};
const luminance = (hex: string) => {
  const [r, g, b] = toRgb(hex).map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (hi + 0.05) / (lo + 0.05);
};
/** Moves `color` toward `toward` in small steps until it reaches `min` contrast on `on`. */
export function readable(color: string, on: string, toward: string, min: number): string {
  for (let i = 0; i <= 20; i++) {
    const c = mixHex(color, toward, i / 20);
    if (contrast(c, on) >= min) return c;
  }
  return toward;
}

const DARK_SURFACE = "#1b2521"; // darkest-mode raised surface in globals.css
const INK = "#0b1210";

export function appAccent(primary: string) {
  const accent = readable(primary, "#ffffff", "#000000", 4.6);
  const soft = mixHex(primary, "#ffffff", 0.88);
  const dAccent = readable(primary, DARK_SURFACE, "#ffffff", 7);
  const dSoft = mixHex(primary, "#131b18", 0.72);
  return {
    light: { accent, hover: mixHex(accent, "#000000", 0.2), fg: "#ffffff", soft, softFg: readable(accent, soft, "#000000", 5) },
    dark: { accent: dAccent, hover: mixHex(dAccent, "#ffffff", 0.25), fg: INK, soft: dSoft, softFg: readable(primary, dSoft, "#ffffff", 7) },
  };
}

/** "" for the default theme, so an untouched store keeps the built-in palette. Selectors avoid quotes on purpose (nothing for HTML to escape). */
export function themeAppCss(t: ThemeSettings): string {
  if (!/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(t.colors.primary) || t.colors.primary.toLowerCase() === DEFAULT_THEME.colors.primary) return "";
  const p = appAccent(t.colors.primary.toLowerCase());
  const vars = (v: (typeof p)["light"]) =>
    `{--accent:${v.accent};--accent-hover:${v.hover};--accent-foreground:${v.fg};--accent-soft:${v.soft};--accent-soft-foreground:${v.softFg};--ring:${v.accent}}`;
  return (
    `:root${vars(p.light)}` +
    `:root[data-store-theme=dark]${vars(p.dark)}` +
    `@media (prefers-color-scheme:dark){:root:not([data-theme=light]):not([data-store-theme=light])${vars(p.dark)}}`
  );
}
