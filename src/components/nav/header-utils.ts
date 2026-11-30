import type { CSSProperties } from "react";
import type { NavItem } from "@/lib/navigation/schema";
import type { HeaderConfig } from "@/lib/site/header-schema";

const HEX = /^#[0-9a-fA-F]{6}$/;
/** Only validated #rrggbb values ever reach inline styles. */
export const safeColor = (c: string | undefined): string | undefined => (c && HEX.test(c) ? c : undefined);

export function headerCssVars(cfg: HeaderConfig): CSSProperties {
  const bg = safeColor(cfg.style.bg);
  const fg = safeColor(cfg.style.fg);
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

/** Menu items without a stored mega entry but with children keep the simple dropdown. */
export type HeaderMenuItem = NavItem;
