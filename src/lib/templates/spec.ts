import { DEFAULT_THEME, type FontKey, type ThemeSettings } from "@/lib/pages/theme-shared";

type Colors = [primary: string, secondary: string, accent: string, background: string, text: string, muted: string];

export function theme(colors: Colors, heading: FontKey, body: FontKey, buttonStyle: ThemeSettings["buttonStyle"], radius: number, more: Partial<ThemeSettings> = {}): ThemeSettings {
  const [primary, secondary, accent, background, text, muted] = colors;
  return { ...DEFAULT_THEME, colors: { primary, secondary, accent, background, text, muted }, fonts: { heading, body }, buttonStyle, radius, ...more };
}
