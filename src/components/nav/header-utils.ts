import type { CSSProperties } from "react";
import type { NavItem } from "@/lib/navigation/schema";
import type { HeaderConfig } from "@/lib/site/header-schema";

const HEX = /^#[0-9a-fA-F]{6}$/;
/** Only validated #rrggbb values ever reach inline styles. */
export const safeColor = (c: string | undefined): string | undefined => (c && HEX.test(c) ? c : undefined);

/** Readable text colour (near-black or white) for a #rrggbb background, by relative luminance. */
export function readableOn(bg: string): string {
  const n = parseInt(bg.slice(1), 16);
  const lin = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  const lum = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  return lum > 0.4 ? "#171717" : "#ffffff";
}

export function headerCssVars(cfg: HeaderConfig): CSSProperties {
  const bg = safeColor(cfg.style.bg);
  // A custom background without a custom text colour must not inherit the page's (possibly dark-mode) text colour.
  const fg = safeColor(cfg.style.fg) ?? (bg ? readableOn(bg) : undefined);
  const vars: Record<string, string> = {};
  if (bg) vars["--hdr-bg"] = bg;
  if (fg) vars["--hdr-fg"] = fg;
  return {
    ...(vars as CSSProperties),
    ...(bg && !cfg.transparentOverHero ? { backgroundColor: bg } : {}),
    ...(fg ? { color: fg } : {}),
    minHeight: cfg.style.height,
  };
}

export const FONT_CLASS: Record<HeaderConfig["style"]["font"], string> = {
  inherit: "",
  sans: "font-sans",
  serif: "font-serif",
  mono: "font-mono",
};

export const SHADOW_CLASS: Record<HeaderConfig["style"]["shadow"], string> = { none: "", sm: "shadow-sm", md: "shadow-md" };

export function findMega(cfg: HeaderConfig, label: string) {
  const l = label.trim().toLowerCase();
  return cfg.mega.find((m) => m.label.trim().toLowerCase() === l && (m.columns.length > 0 || m.promo));
}

/**
 * Top-level labels of the 'header' nav menu that a mega entry can attach to, for the admin editor's picker
 * (pure helper, no free-typed label matching). `taken` excludes labels already used by other mega entries
 * (case-insensitive) unless it equals `current`, so the picker can still show the entry being edited.
 */
export function megaLabelOptions(items: NavItem[], mega: HeaderConfig["mega"], current?: string): string[] {
  const takenLower = new Set(
    mega.map((m) => m.label.trim().toLowerCase()).filter((l) => l !== (current ?? "").trim().toLowerCase()),
  );
  const seen = new Set<string>();
  const out: string[] = [];
  for (const it of items) {
    const label = it.label.trim();
    if (!label) continue;
    const l = label.toLowerCase();
    if (seen.has(l) || takenLower.has(l)) continue;
    seen.add(l);
    out.push(label);
  }
  return out;
}

/** Menu items without a stored mega entry but with children keep the simple dropdown. */
export type HeaderMenuItem = NavItem;
