/**
 * Pure, side-effect-free theme helpers shared by the admin theme switch and the storefront
 * theme toggle. Each surface (admin / storefront) keeps its own localStorage key and
 * html[data-*] attribute so the two preferences are independent — switching the storefront
 * to dark does not flip the admin UI and vice versa. See `src/components/theme/StorefrontTheme.tsx`
 * for the storefront wiring and `src/components/admin/theme.ts` for the admin equivalent.
 */

export type ThemePref = "system" | "light" | "dark";

export const isThemePref = (v: unknown): v is ThemePref => v === "system" || v === "light" || v === "dark";

/** Which html[data-*] value (or none, meaning "follow the OS") a preference maps to. */
export function themeAttr(pref: ThemePref): "light" | "dark" | null {
  return pref === "system" ? null : pref;
}

/** Storefront-specific storage key + attribute (kept separate from the admin ones on purpose). */
export const STORE_THEME_KEY = "store-theme";
export const STORE_THEME_ATTR = "data-store-theme";

/**
 * Builds the tiny inline no-flash bootstrap script: reads `key` from localStorage before paint
 * and sets/removes `attr` on <html> accordingly. Returned as a string so it can be embedded via
 * dangerouslySetInnerHTML from a server component; it contains no user-controlled data.
 */
export function noFlashThemeScript(key: string, attr: string): string {
  const k = JSON.stringify(key);
  const a = JSON.stringify(attr);
  return `try{var t=localStorage.getItem(${k});var e=document.documentElement;if(t==="light"||t==="dark"){e.setAttribute(${a},t)}else{e.removeAttribute(${a})}}catch(_){}`;
}
