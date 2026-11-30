import { getThemeSettings, themeCss } from "@/lib/pages/theme";

/** Emits the theme CSS variables (--theme-*). Reads cached settings, so render it inside a Suspense boundary. */
export async function ThemeStyle() {
  const theme = await getThemeSettings();
  return <style>{themeCss(theme)}</style>;
}
