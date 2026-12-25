/**
 * Scoped-stylesheet generator for the block style object (v2). Pure: no React, no DOM.
 *
 * SECURITY: every character of the output comes from (a) fixed string literals in this file, (b) integers that went
 * through Math.round + clamping, (c) hex colors re-checked against a strict regex, (d) theme token names looked up
 * in a fixed table, (e) enum values looked up in tables, and (f) the block id after a strict re-sanitisation.
 * Raw input strings are never interpolated. The only URL (background image) is returned separately as an inline
 * style value (never inside the stylesheet) and passes a conservative character whitelist.
 * Output also avoids < > & quotes so an HTML serializer cannot alter it.
 */
import type { CSSProperties } from "react";
import { DEFAULT_COLORS, THEME_TOKENS, type ThemeToken } from "@/lib/pages/theme-shared";
import { isSafeUrl } from "./safe-core";
import { HEX_RE, isDarkHex, type DeviceOverride, type Spacing, type StyleProps } from "./shared";

export const BP_TABLET = 1023;
export const BP_MOBILE = 639;

const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

/** CSS class for a block instance ("b-<id>"), or null if the id is not a plain identifier. */
export function blockClass(id: string): string | null {
  return typeof id === "string" && ID_RE.test(id) ? `b-${id}` : null;
}
/** Class for the inner layout element of a container. */
export const innerClass = (cls: string) => `${cls}-in`;

/** Hex color or theme token -> CSS color value, or null. Tokens become var(--theme-x, <default>). */
export function resolveColor(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const s = v.trim();
  if (HEX_RE.test(s)) return s.toLowerCase();
  if ((THEME_TOKENS as readonly string[]).includes(s)) return `var(--theme-${s},${DEFAULT_COLORS[s as ThemeToken]})`;
  return null;
}

const int = (n: unknown, min: number, max: number): number | null =>
  typeof n === "number" && Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) || 0 : null;

/** Spacing value scaled by the theme spacing scale. */
const sp = (n: number) => `calc(${n}px * var(--theme-space,1))`;

const POS: Record<string, string> = {
  "top-left": "left top",
  top: "center top",
  "top-right": "right top",
  left: "left center",
  center: "center center",
  right: "right center",
  "bottom-left": "left bottom",
  bottom: "center bottom",
  "bottom-right": "right bottom",
};
const SHADOW: Record<string, string> = {
  none: "none",
  sm: "0 1px 2px rgba(0,0,0,.08)",
  md: "0 4px 12px rgba(0,0,0,.12)",
  lg: "0 10px 30px rgba(0,0,0,.16)",
  xl: "0 20px 50px rgba(0,0,0,.22)",
};
const SIZE: Record<string, string> = { cover: "cover", contain: "contain", auto: "auto" };
const REPEAT: Record<string, string> = { "no-repeat": "no-repeat", repeat: "repeat", "repeat-x": "repeat-x", "repeat-y": "repeat-y" };
const BSTYLE: Record<string, string> = { solid: "solid", dashed: "dashed", dotted: "dotted" };
const VALIGN: Record<string, string> = { top: "flex-start", center: "center", bottom: "flex-end" };
const TALIGN: Record<string, string> = { left: "left", center: "center", right: "right" };
const AI: Record<string, string> = { start: "flex-start", center: "center", end: "flex-end", stretch: "stretch" };
const JC: Record<string, string> = { start: "flex-start", center: "center", end: "flex-end", between: "space-between", around: "space-around" };
const ANIM_FROM: Record<string, string> = {
  fade: "none",
  "slide-up": "translateY(24px)",
  "slide-left": "translateX(-24px)",
  zoom: "scale(.92)",
};

/** Conservative whitelist for a URL that ends up inside an inline url("...") value. */
const CSS_URL_RE = /^[A-Za-z0-9\-._~:/?#@!$*+,=%&]+$/;
export function cssSafeUrl(u: unknown): string | null {
  if (typeof u !== "string") return null;
  const v = u.trim();
  if (!v || v.length > 2048 || !isSafeUrl(v) || !CSS_URL_RE.test(v)) return null;
  return v;
}

function rgbaOf(hex: string, opacityPct: number): string | null {
  if (!HEX_RE.test(hex)) return null;
  let h = hex.slice(1);
  if (h.length === 3) h = h.replace(/./g, (c) => c + c);
  const n = parseInt(h, 16);
  const a = Math.round(opacityPct) / 100;
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

function spacingDecls(s: Spacing | undefined): string[] {
  if (!s) return [];
  const out: string[] = [];
  const add = (prop: string, v: unknown, min: number, max: number) => {
    const n = int(v, min, max);
    if (n !== null) out.push(`${prop}:${sp(n)}`);
  };
  add("padding-top", s.paddingTop, 0, 400);
  add("padding-right", s.paddingRight, 0, 400);
  add("padding-bottom", s.paddingBottom, 0, 400);
  add("padding-left", s.paddingLeft, 0, 400);
  add("margin-top", s.marginTop, -100, 400);
  add("margin-bottom", s.marginBottom, -100, 400);
  return out;
}

export type InnerLayout = {
  kind: "stack" | "columns" | "grid";
  columns: number;
  gap: number;
  alignItems: string;
  justify: string;
  direction: string;
  wrap: boolean;
  equalHeight: boolean;
  minItemWidth: number;
};

function innerDecls(l: InnerLayout, over: { columns?: number; gap?: number } = {}, device: "base" | "tablet" | "mobile" = "base"): string[] {
  const out: string[] = [];
  const gap = int(over.gap ?? (device === "base" ? l.gap : undefined), 0, 120);
  const cols = int(l.columns, 1, 4) ?? 2;
  const ocols = int(over.columns, 1, 4);
  if (device === "base") {
    if (l.kind === "stack") {
      out.push("display:flex");
      out.push(`flex-direction:${l.direction === "row" ? "row" : "column"}`);
      out.push(`flex-wrap:${l.wrap ? "wrap" : "nowrap"}`);
      out.push(`justify-content:${JC[l.justify] ?? "flex-start"}`);
      out.push(`align-items:${AI[l.alignItems] ?? "stretch"}`);
    } else {
      out.push("display:grid");
      out.push(
        l.kind === "columns"
          ? `grid-template-columns:repeat(${cols},minmax(0,1fr))`
          : `grid-template-columns:repeat(auto-fit,minmax(min(100%,${int(l.minItemWidth, 120, 600) ?? 240}px),1fr))`,
      );
      out.push(`align-items:${l.equalHeight ? "stretch" : (AI[l.alignItems] ?? "stretch")}`);
    }
    out.push(`gap:${sp(gap ?? 16)}`);
    return out;
  }
  if (l.kind !== "stack") {
    const dflt = device === "mobile" ? 1 : cols > 2 ? 2 : cols;
    if (ocols !== null || l.kind === "columns") out.push(`grid-template-columns:repeat(${ocols ?? dflt},minmax(0,1fr))`);
  } else if (device === "mobile" && l.direction === "row" && !l.wrap) {
    out.push("flex-direction:column");
  }
  if (gap !== null) out.push(`gap:${sp(gap)}`);
  return out;
}

function deviceDecls(o: DeviceOverride | undefined): string[] {
  if (!o) return [];
  const out = spacingDecls(o.spacing);
  if (o.textAlign && Object.hasOwn(TALIGN, o.textAlign)) out.push(`text-align:${TALIGN[o.textAlign]}`);
  const fs = int(o.fontScale, 50, 200);
  if (fs !== null) out.push(`font-size:${fs}%`);
  if (o.hide === true) out.push("display:none!important");
  return out;
}

export type BlockStyles = {
  /** Scoped stylesheet text ("" when nothing to emit). Safe to place in a style element. */
  css: string;
  /** Inline style values that cannot live in the stylesheet (background image URL). */
  inline: CSSProperties;
  /** Wrapper class ("b-<id>") to put on the block wrapper, or null. */
  className: string | null;
  /** Whether the block has an entrance animation (wrapper must be the client AnimatedSection). */
  animated: boolean;
  animationOnce: boolean;
};

/**
 * Build the scoped CSS for one block. `inner` (containers only) styles the inner layout element,
 * whose class is innerClass(className).
 */
export function buildBlockStyles(id: string, style: Partial<StyleProps> | undefined, inner?: InnerLayout): BlockStyles {
  const cls = blockClass(id);
  const empty: BlockStyles = { css: "", inline: {}, className: cls, animated: false, animationOnce: true };
  if (!cls) return { ...empty, className: null };
  const s = style ?? {};
  const S = `.${cls}.${cls}`; // doubled class: beats Tailwind utilities (legacy padding/background classes) regardless of source order
  const base: string[] = [...spacingDecls(s.spacing)];
  const inline: CSSProperties = {};

  const tc = resolveColor(s.textColor);
  if (tc) base.push(`color:${tc}`);

  // background (object form only; legacy string forms are handled by legacyStyleClasses)
  const bg = s.background;
  if (bg && typeof bg === "object") {
    if (bg.type === "color") {
      const c = resolveColor(bg.color);
      if (c) {
        base.push(`background-color:${c}`);
        if (!tc && HEX_RE.test(c)) base.push(`color:${isDarkHex(c) ? "#ffffff" : "#171717"}`);
      }
    } else if (bg.type === "gradient" && bg.gradient) {
      const from = resolveColor(bg.gradient.from);
      const to = resolveColor(bg.gradient.to);
      const via = bg.gradient.via ? resolveColor(bg.gradient.via) : null;
      const angle = int(bg.gradient.angle, 0, 360) ?? 135;
      if (from && to) base.push(`background-image:linear-gradient(${angle}deg,${[from, via, to].filter(Boolean).join(",")})`);
    } else if (bg.type === "image" && bg.image) {
      const url = cssSafeUrl(bg.image.url);
      if (url) {
        const pos = POS[bg.image.position] ?? POS.center;
        const size = SIZE[bg.image.size] ?? "cover";
        const rep = REPEAT[bg.image.repeat] ?? "no-repeat";
        const oc = bg.overlay && int(bg.overlay.opacity, 0, 90) ? rgbaOf(bg.overlay.color, int(bg.overlay.opacity, 0, 90)!) : null;
        if (oc) {
          inline.backgroundImage = `linear-gradient(${oc},${oc}), url("${url}")`;
          base.push(`background-position:0 0,${pos}`, `background-size:100% 100%,${size}`, `background-repeat:no-repeat,${rep}`);
        } else {
          inline.backgroundImage = `url("${url}")`;
          base.push(`background-position:${pos}`, `background-size:${size}`, `background-repeat:${rep}`);
        }
        if (bg.image.fixed === true) base.push("background-attachment:fixed");
      }
    }
  }

  const b = s.border;
  if (b && typeof b === "object") {
    const w = int(b.width, 0, 12) ?? 0;
    const c = resolveColor(b.color) ?? "#e5e5e5";
    if (w > 0) base.push(`border:${w}px ${BSTYLE[b.style] ?? "solid"} ${c}`);
    if (b.radius === "full") base.push("border-radius:9999px", "overflow:hidden");
    else {
      const r = int(b.radius, 0, 64);
      if (r) base.push(`border-radius:${r}px`, "overflow:hidden");
    }
  }
  if (s.shadow && Object.hasOwn(SHADOW, s.shadow) && s.shadow !== "none") base.push(`box-shadow:${SHADOW[s.shadow]}`);
  const op = int(s.opacity, 10, 100);
  if (op !== null && op < 100) base.push(`opacity:${op / 100}`);
  if (s.minHeight === "screen") base.push("min-height:100vh");
  else {
    const mh = int(s.minHeight, 0, 1200);
    if (mh) base.push(`min-height:${mh}px`);
  }
  if (s.verticalAlign && Object.hasOwn(VALIGN, s.verticalAlign)) {
    base.push("display:flex", "flex-direction:column", `justify-content:${VALIGN[s.verticalAlign]}`);
  }
  const mw = int(s.maxWidth, 320, 1920);
  if (s.maxWidth !== "none" && mw !== null) base.push(`max-width:${mw}px`, "margin-left:auto", "margin-right:auto");

  const rules: string[] = [];
  if (base.length) rules.push(`${S}{${base.join(";")}}`);
  // Full width with side padding set to 0 means edge to edge: drop the content box's own gutter too.
  if (s.width === "full" && s.spacing?.paddingLeft === 0 && s.spacing?.paddingRight === 0) rules.push(`${S}>div{padding-left:0;padding-right:0}`);
  if (inner) rules.push(`.${innerClass(cls)}{${innerDecls(inner).join(";")}}`);

  const media = (bp: number, key: "tablet" | "mobile") => {
    const o = s.responsive?.[key];
    const parts: string[] = [];
    const d = deviceDecls(o);
    if (d.length) parts.push(`${S}{${d.join(";")}}`);
    if (inner) {
      const id2 = innerDecls(inner, { columns: o?.columns, gap: o?.gap }, key);
      if (id2.length) parts.push(`.${innerClass(cls)}{${id2.join(";")}}`);
    }
    if (key === "mobile" && s.background && typeof s.background === "object" && s.background.type === "image" && s.background.image?.fixed) {
      parts.push(`${S}{background-attachment:scroll}`);
    }
    if (parts.length) rules.push(`@media (max-width:${bp}px){${parts.join("")}}`);
  };
  media(BP_TABLET, "tablet");
  media(BP_MOBILE, "mobile");

  let animated = false;
  const a = s.animation;
  if (a && typeof a === "object" && Object.hasOwn(ANIM_FROM, a.type)) {
    const dur = int(a.duration, 100, 1500) ?? 600;
    const delay = int(a.delay, 0, 1000) ?? 0;
    const tr = `transition:opacity ${dur}ms ease ${delay}ms,transform ${dur}ms ease ${delay}ms`;
    rules.push(
      `@media (prefers-reduced-motion:no-preference){` +
        `${S}[data-anim]{${tr}}` +
        `${S}[data-anim]:not([data-in]){opacity:0;transform:${ANIM_FROM[a.type]}}` +
        `${S}[data-anim][data-in]{opacity:${op !== null ? op / 100 : 1};transform:none}` +
        `}`,
    );
    animated = true;
  }

  return { css: rules.join(""), inline, className: cls, animated, animationOnce: a?.once !== false };
}

/* ---------- legacy (v1) style keys -> Tailwind class lookups (never interpolate raw values) ---------- */

const PAD: Record<string, string> = { none: "py-0", sm: "py-4", md: "py-8", lg: "py-14", xl: "py-24" };
const BG: Record<string, string> = {
  none: "",
  muted: "bg-neutral-100 text-neutral-900",
  accent: "bg-[var(--theme-primary,#0f5c4d)] text-white",
  dark: "bg-neutral-900 text-white",
};
const ALIGN: Record<string, string> = { left: "text-left", center: "text-center", right: "text-right" };

/** v1 keys (paddingY, string background, textAlign, hideOnMobile/Desktop) -> classes + hex background style. */
export function legacyStyleClasses(
  s: Partial<StyleProps> | undefined,
  legacyPad: string,
): { classes: string[]; css?: CSSProperties } {
  const classes: string[] = [s && s.paddingY && s.paddingY !== "auto" && Object.hasOwn(PAD, s.paddingY) ? PAD[s.paddingY] : legacyPad];
  let css: CSSProperties | undefined;
  if (s) {
    const bg = s.background;
    if (typeof bg === "string") {
      if (Object.hasOwn(BG, bg)) classes.push(BG[bg]);
      else if (HEX_RE.test(bg)) {
        css = { backgroundColor: bg };
        classes.push(isDarkHex(bg) ? "text-white" : "text-neutral-900");
      }
    }
    classes.push(ALIGN[s.textAlign ?? "left"] ?? "");
    if (s.hideOnMobile && s.hideOnDesktop) classes.push("hidden");
    else if (s.hideOnMobile) classes.push("max-md:hidden");
    else if (s.hideOnDesktop) classes.push("md:hidden");
  }
  return { classes: classes.filter(Boolean), css };
}
