/**
 * Beginner style presets <-> the real style props (pure, no React).
 * Every preset maps to values the existing style schema already accepts; existing values are reverse-mapped to the
 * nearest preset, or "custom" when they cannot be represented (nothing is ever rewritten unless the person clicks).
 */
import { HEX_RE } from "@/components/blocks/shared";
import { isObj } from "../util";

type Obj = Record<string, unknown>;

export function clamp(n: number, a: number, b: number): number {
  return Math.min(b, Math.max(a, n));
}

/* ---------- background ---------- */

export type BgPreset = "light" | "soft" | "brand" | "dark" | "photo" | "custom";
export const BG_PRESETS: { id: Exclude<BgPreset, "custom">; label: string }[] = [
  { id: "light", label: "Light" },
  { id: "soft", label: "Soft grey" },
  { id: "brand", label: "Brand colour" },
  { id: "dark", label: "Dark" },
  { id: "photo", label: "Photo" },
];

export function bgPresetOf(style: Obj): BgPreset {
  const bg = style.background;
  if (bg === undefined || bg === "none") return "light";
  if (bg === "muted") return "soft";
  if (bg === "accent") return "brand";
  if (bg === "dark") return "dark";
  if (typeof bg === "string") return HEX_RE.test(bg) ? "custom" : "light";
  if (isObj(bg)) {
    if (bg.type === "none" || bg.type === undefined) return isObj(bg.overlay) ? "custom" : "light";
    if (bg.type === "image") return "photo";
    if (bg.type === "color") return bg.color === "primary" ? "brand" : bg.color === "background" ? "light" : bg.color === "muted" ? "soft" : "custom";
  }
  return "custom";
}

export const PHOTO_DEFAULT_DARKNESS = 30;

export function photoOf(style: Obj): { url: string; alt: string; darkness: number } {
  const bg = isObj(style.background) ? style.background : {};
  const img = isObj(bg.image) ? bg.image : {};
  const ov = isObj(bg.overlay) ? bg.overlay : {};
  return { url: typeof img.url === "string" ? img.url : "", alt: typeof img.alt === "string" ? img.alt : "", darkness: typeof ov.opacity === "number" ? clamp(ov.opacity, 0, 90) : 0 };
}

/** The `background` value to write for a preset (photo needs the url; custom needs a hex colour). */
export function bgValueFor(preset: BgPreset, arg?: unknown): unknown {
  switch (preset) {
    case "light":
      return "none";
    case "soft":
      return "muted";
    case "brand":
      return { type: "color", color: "primary" };
    case "dark":
      return "dark";
    case "custom":
      return typeof arg === "string" && HEX_RE.test(arg) ? arg : "none";
    case "photo": {
      const p = isObj(arg) ? arg : {};
      return {
        type: "image",
        image: { url: typeof p.url === "string" ? p.url : "", alt: typeof p.alt === "string" ? p.alt : "", position: "center", size: "cover", repeat: "no-repeat", fixed: false },
        overlay: { color: "#000000", opacity: clamp(typeof p.darkness === "number" ? p.darkness : PHOTO_DEFAULT_DARKNESS, 0, 90) },
      };
    }
  }
}

/** Approximate background colour (hex) for contrast checks; null when unknown (photos, gradients). */
export function bgHexOf(style: Obj, colors: Record<string, string>): string | null {
  const bg = style.background;
  const p = bgPresetOf(style);
  if (p === "light") return colors.background ?? "#ffffff";
  if (p === "soft") return "#f5f5f5";
  if (p === "dark") return "#171717";
  if (p === "brand") return bg === "accent" ? "#4f46e5" : (colors.primary ?? null);
  if (p === "custom") {
    if (typeof bg === "string" && HEX_RE.test(bg)) return bg;
    if (isObj(bg) && bg.type === "color" && typeof bg.color === "string") return HEX_RE.test(bg.color) ? bg.color : (colors[bg.color] ?? null);
  }
  return null;
}

/* ---------- text colour ---------- */

export type TextPreset = "auto" | "light" | "dark" | "custom";
export const TEXT_LIGHT = "#ffffff";
export const TEXT_DARK = "#111827";

export function textPresetOf(style: Obj): TextPreset {
  const c = style.textColor;
  if (c === undefined || c === "") return "auto";
  if (typeof c !== "string") return "custom";
  const l = c.toLowerCase();
  if (l === TEXT_LIGHT || l === "#fff") return "light";
  if (l === TEXT_DARK) return "dark";
  return "custom";
}
export const textValueFor = (p: Exclude<TextPreset, "custom">): string | undefined => (p === "light" ? TEXT_LIGHT : p === "dark" ? TEXT_DARK : undefined);

/* ---------- space around ---------- */

export type SpacePreset = "none" | "small" | "medium" | "large" | "custom";
export const SPACE_PRESETS: { id: Exclude<SpacePreset, "custom">; label: string; px: number | null }[] = [
  { id: "none", label: "None", px: 0 },
  { id: "small", label: "Small", px: 24 },
  { id: "medium", label: "Medium", px: null }, // the section's own default spacing
  { id: "large", label: "Large", px: 96 },
];

const bucket = (v: number): SpacePreset => (v <= 8 ? "none" : v <= 36 ? "small" : v <= 72 ? "medium" : "large");

export function spacePresetOf(style: Obj): SpacePreset {
  const sp = isObj(style.spacing) ? style.spacing : {};
  const t = sp.paddingTop;
  const b = sp.paddingBottom;
  const tn = typeof t === "number";
  const bn = typeof b === "number";
  if (!tn && !bn) return "medium";
  if (tn && bn && bucket(t) !== bucket(b)) return "custom";
  return bucket(tn ? t : (b as number));
}

/** New `spacing` object for a preset (undefined when nothing is left). Keeps side/margin values. */
export function spacingFor(style: Obj, preset: Exclude<SpacePreset, "custom">): Obj | undefined {
  const next: Obj = isObj(style.spacing) ? { ...style.spacing } : {};
  const px = SPACE_PRESETS.find((s) => s.id === preset)?.px ?? null;
  if (px === null) {
    delete next.paddingTop;
    delete next.paddingBottom;
  } else {
    next.paddingTop = px;
    next.paddingBottom = px;
  }
  return Object.keys(next).length ? next : undefined;
}

/* ---------- alignment, width, corners, animation, visibility ---------- */

export type Align = "left" | "center" | "right";
export const alignOf = (style: Obj): Align => (style.textAlign === "center" || style.textAlign === "right" ? style.textAlign : "left");

export type WidthPreset = "contained" | "wide" | "full";
export const WIDTH_PRESETS: { id: WidthPreset; label: string }[] = [
  { id: "contained", label: "Normal" },
  { id: "wide", label: "Wide" },
  { id: "full", label: "Full" },
];
export const widthOf = (style: Obj): WidthPreset => (style.width === "wide" || style.width === "full" ? style.width : "contained");

export type CornerPreset = "none" | "soft" | "round";
export const CORNER_PRESETS: { id: CornerPreset; label: string; radius: number }[] = [
  { id: "none", label: "None", radius: 0 },
  { id: "soft", label: "Soft", radius: 12 },
  { id: "round", label: "Round", radius: 32 },
];
export function cornerOf(style: Obj): CornerPreset {
  const r = isObj(style.border) ? style.border.radius : 0;
  if (r === "full") return "round";
  if (typeof r !== "number" || r <= 2) return "none";
  return r <= 20 ? "soft" : "round";
}
/** New `border` object for a corner preset (keeps an existing visible border; undefined when nothing remains). */
export function borderFor(style: Obj, preset: CornerPreset): Obj | undefined {
  const cur = isObj(style.border) ? style.border : null;
  const radius = CORNER_PRESETS.find((c) => c.id === preset)?.radius ?? 0;
  if (!cur) return radius === 0 ? undefined : { width: 0, style: "solid", color: "#e5e5e5", radius };
  return radius === 0 && !cur.width ? undefined : { ...cur, radius };
}

export type AnimPreset = "none" | "fade" | "slide-up" | "other";
export const ANIM_OPTIONS: { id: Exclude<AnimPreset, "other">; label: string }[] = [
  { id: "none", label: "None" },
  { id: "fade", label: "Fade in" },
  { id: "slide-up", label: "Slide up" },
];
export function animOf(style: Obj): AnimPreset {
  const t = isObj(style.animation) ? style.animation.type : "none";
  return t === "none" || t === undefined ? "none" : t === "fade" || t === "slide-up" ? t : "other";
}
export function animationFor(style: Obj, preset: Exclude<AnimPreset, "other">): Obj | undefined {
  if (preset === "none") return undefined;
  const cur = isObj(style.animation) ? style.animation : {};
  return { duration: 600, delay: 0, once: true, ...cur, type: preset };
}

/** "Show on" checkboxes -> the two existing hide flags. */
export const showOn = (style: Obj): { computer: boolean; phone: boolean } => ({ computer: style.hideOnDesktop !== true, phone: style.hideOnMobile !== true });
