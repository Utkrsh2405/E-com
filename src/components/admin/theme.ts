export type ThemePref = "system" | "light" | "dark";
export const THEME_KEY = "theme";
export const isThemePref = (v: unknown): v is ThemePref => v === "system" || v === "light" || v === "dark";

/** Pure: which html[data-theme] value (or none) a preference maps to. */
export function themeAttr(pref: ThemePref): "light" | "dark" | null {
  return pref === "system" ? null : pref;
}
