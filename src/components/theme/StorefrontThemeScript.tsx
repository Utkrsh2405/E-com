import { ADMIN_THEME_ATTR, STORE_THEME_ATTR, STORE_THEME_KEY, noFlashThemeScript } from "@/lib/theme";

const SCRIPT = noFlashThemeScript(STORE_THEME_KEY, STORE_THEME_ATTR, ADMIN_THEME_ATTR);

/**
 * No-flash theme bootstrap for the storefront. Render once near the top of the (shop)/(home)
 * layouts, before anything else paints. Mirrors `ThemeScript` in `src/components/admin/ThemeSwitch.tsx`
 * but uses its own localStorage key / data attribute so the storefront preference is independent
 * of the admin one. Content is a static constant (no user data), so dangerouslySetInnerHTML is safe here.
 */
export function StorefrontThemeScript() {
  return <script suppressHydrationWarning dangerouslySetInnerHTML={{ __html: SCRIPT }} />;
}
