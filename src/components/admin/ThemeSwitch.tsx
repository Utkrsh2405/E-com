import { ADMIN_THEME_ATTR, STORE_THEME_ATTR, noFlashThemeScript } from "@/lib/theme";
import { THEME_KEY } from "./theme";
import { ThemeSwitchControl, ThemeToggleButtonControl } from "./ThemeSwitchClient";

export { ThemeSwitchControl as ThemeSwitch, ThemeToggleButtonControl as ThemeToggleButton };

/**
 * No-flash theme bootstrap. Render once in the admin shell (e.g. at the top of <AdminFrame>).
 * Reads localStorage 'theme' (system|light|dark) before paint and sets html[data-theme] for light/dark.
 * Inline + tiny + no eval: safe under a script-src policy that allows inline scripts / a nonce.
 * Content is a static constant (no user data), so dangerouslySetInnerHTML is safe here.
 */
const SCRIPT = noFlashThemeScript(THEME_KEY, ADMIN_THEME_ATTR, STORE_THEME_ATTR);

export function ThemeScript({ nonce }: { nonce?: string }) {
  return <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: SCRIPT }} />;
}
