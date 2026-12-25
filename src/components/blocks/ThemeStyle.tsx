import { getThemeSettings, themeCss } from "@/lib/pages/theme";
import { themeAppCss } from "@/lib/pages/theme-app";

/** Emits the theme CSS variables (--theme-*). Reads cached settings, so render it inside a Suspense boundary. */
export async function ThemeStyle() {
  const theme = await getThemeSettings();
  return <style>{themeCss(theme) + themeAppCss(theme)}</style>;
}
