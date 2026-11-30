import { themeSchema, DEFAULT_THEME, type ThemeSettings } from "./theme-shared";

/** One-click theme looks. Pure data: client + server safe. Fonts come from the safe FONT_STACKS list only. */
export type ThemePreset = { id: string; name: string; description: string; settings: ThemeSettings };

type Def = {
  id: string;
  name: string;
  description: string;
  c: [primary: string, secondary: string, accent: string, background: string, text: string, muted: string];
  fonts: [heading: ThemeSettings["fonts"]["heading"], body: ThemeSettings["fonts"]["body"]];
  radius: number;
  button: ThemeSettings["buttonStyle"];
  extra?: Partial<Pick<ThemeSettings, "containerWidth" | "baseFontSize" | "spacingScale">>;
};

const make = (d: Def): ThemePreset => ({
  id: d.id,
  name: d.name,
  description: d.description,
  settings: themeSchema.parse({
    colors: { primary: d.c[0], secondary: d.c[1], accent: d.c[2], background: d.c[3], text: d.c[4], muted: d.c[5] },
    fonts: { heading: d.fonts[0], body: d.fonts[1] },
    radius: d.radius,
    buttonStyle: d.button,
    ...d.extra,
  }),
});

const DEFS: Def[] = [
  { id: "light", name: "Fresh light", description: "Clean white with a friendly indigo.", c: ["#4338ca", "#1f2937", "#f59e0b", "#ffffff", "#171717", "#f3f4f6"], fonts: ["system-sans", "system-sans"], radius: 8, button: "rounded" },
  { id: "dark", name: "Midnight", description: "Dark mode look with bright text.", c: ["#5b52e8", "#e5e7eb", "#fbbf24", "#111827", "#f3f4f6", "#1f2937"], fonts: ["system-sans", "system-sans"], radius: 10, button: "rounded" },
  { id: "warm", name: "Warm terracotta", description: "Earthy, welcoming and handmade.", c: ["#b4492b", "#4a2c1d", "#e0a030", "#fffaf4", "#2b1d14", "#f6e9dc"], fonts: ["georgia", "system-sans"], radius: 10, button: "rounded" },
  { id: "cool", name: "Cool ocean", description: "Calm blues for tech and trust.", c: ["#1d4ed8", "#0f2a52", "#06b6d4", "#ffffff", "#0f172a", "#eaf1fb"], fonts: ["system-sans", "system-sans"], radius: 6, button: "rounded" },
  { id: "bold", name: "Bold pop", description: "Loud colors and square buttons.", c: ["#c0172e", "#111111", "#ffd400", "#ffffff", "#111111", "#f4f4f4"], fonts: ["trebuchet", "system-sans"], radius: 0, button: "square", extra: { spacingScale: 90 } },
  { id: "luxury", name: "Luxury noir", description: "Black and gold with elegant serif headings.", c: ["#8a6d1f", "#141414", "#c9a24a", "#faf8f3", "#1a1a1a", "#efebe2"], fonts: ["palatino", "palatino"], radius: 2, button: "square", extra: { spacingScale: 120 } },
  { id: "pastel", name: "Soft pastel", description: "Gentle pinks and lilacs.", c: ["#9d3a7a", "#4a2a5e", "#f7a8c4", "#fffafc", "#2d1b3a", "#fbe9f1"], fonts: ["trebuchet", "system-sans"], radius: 20, button: "pill" },
  { id: "mono", name: "Black and white", description: "Timeless monochrome.", c: ["#111111", "#2a2a2a", "#777777", "#ffffff", "#111111", "#f2f2f2"], fonts: ["system-sans", "system-sans"], radius: 0, button: "square" },
  { id: "nature", name: "Forest green", description: "Natural greens for organic brands.", c: ["#2f6b3f", "#1d3a2a", "#c58b2a", "#fbfcf7", "#1b2a20", "#e8f0e1"], fonts: ["georgia", "system-sans"], radius: 12, button: "rounded" },
  { id: "sunset", name: "Sunset", description: "Warm orange to magenta energy.", c: ["#be2f5f", "#4a1942", "#f08a24", "#fffaf6", "#2a1226", "#fdebdc"], fonts: ["system-sans", "system-sans"], radius: 14, button: "pill" },
  { id: "slate", name: "Calm slate", description: "Muted blue-grey for a quiet, modern shop.", c: ["#3d5a80", "#1e2a38", "#e07a5f", "#f8fafc", "#1e293b", "#e8edf3"], fonts: ["system-sans", "system-sans"], radius: 8, button: "rounded", extra: { baseFontSize: 17 } },
];

export const THEME_PRESETS: ThemePreset[] = DEFS.map(make);

export const getThemePreset = (id: string): ThemePreset | undefined => THEME_PRESETS.find((p) => p.id === id);

/** Pure: the full theme a preset produces. Layout-only fields (container width) keep the current value. */
export function applyPreset(current: ThemeSettings, preset: ThemePreset): ThemeSettings {
  return themeSchema.parse({ ...preset.settings, containerWidth: current.containerWidth ?? DEFAULT_THEME.containerWidth });
}
