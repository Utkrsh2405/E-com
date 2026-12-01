// Pure: map a colour option value ("Navy Blue") to a CSS colour for swatches. Unknown -> null (render a text chip).
const COLORS: Record<string, string> = {
  black: "#111111", white: "#ffffff", red: "#dc2626", blue: "#2563eb", navy: "#1e3a5f", green: "#16a34a", olive: "#6b7a2a",
  yellow: "#facc15", orange: "#f97316", pink: "#ec4899", purple: "#9333ea", violet: "#7c3aed", brown: "#7c4a2d", tan: "#d2b48c",
  beige: "#e8dcc2", cream: "#f5efe0", grey: "#9ca3af", gray: "#9ca3af", silver: "#c0c0c0", gold: "#d4af37", maroon: "#7f1d1d",
  teal: "#0d9488", turquoise: "#2dd4bf", khaki: "#c3b091", mustard: "#d4a017", peach: "#fdba8c", mint: "#a7f3d0", lavender: "#c4b5fd",
  coral: "#fb7185", burgundy: "#800020", charcoal: "#36454f", rose: "#f43f5e", sky: "#38bdf8", ivory: "#fffff0",
};

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

export function swatchColor(value: string): string | null {
  const v = value.trim().toLowerCase();
  if (HEX.test(v)) return v;
  if (Object.hasOwn(COLORS, v)) return COLORS[v];
  for (const word of v.split(/[\s/_-]+/).reverse()) if (Object.hasOwn(COLORS, word)) return COLORS[word];
  return null;
}

export const isColorOption = (name: string) => /^(colou?rs?|shade|finish)$/i.test(name.trim());
