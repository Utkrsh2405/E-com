import { z } from "zod";
import { isSafeUrl } from "@/components/blocks/safe";

/** Header designer config (StoreSetting 'header-config'). Pure module: usable on server and client. */
export const HEADER_KEY = "header-config";

export const hexColor = z
  .string()
  .trim()
  .max(7)
  .refine((s) => s === "" || /^#[0-9a-fA-F]{6}$/.test(s), "Use a #rrggbb color or leave empty for the theme default");

/** "" | https URL | /path | #anchor. (isSafeUrl also permits http; plain http is rejected here.) */
export const safeUrl = z
  .string()
  .trim()
  .max(2048)
  .refine((s) => s === "" || s.startsWith("#") || (isSafeUrl(s) && !/^http:/i.test(s)), "Must be an https URL, a /path or #anchor");
const text = (n: number) => z.string().trim().max(n);

export const linkSchema = z.strictObject({
  label: text(60).min(1, "Label required"),
  href: safeUrl.refine((s) => s !== "", "URL required"),
});

export const megaColumn = z.strictObject({ title: text(60), links: z.array(linkSchema).max(8) });
export const megaPromo = z.strictObject({ image: safeUrl, title: text(80), cta: text(40), href: safeUrl });
export const megaEntry = z.strictObject({
  /** Matches the label of a top-level item in the 'header' navigation menu (case-insensitive). */
  label: text(80).min(1),
  columns: z.array(megaColumn).max(4),
  promo: megaPromo.nullable(),
});

export const headerConfigSchema = z.strictObject({
  layout: z.enum(["logo-left", "logo-center", "side", "split"]),
  menuPosition: z.enum(["left", "center", "right"]),
  sticky: z.boolean(),
  transparentOverHero: z.boolean(),
  logo: z.strictObject({ imageUrl: safeUrl, text: text(40), height: z.number().int().min(16).max(80) }),
  announcement: z.strictObject({
    enabled: z.boolean(),
    messages: z.array(z.strictObject({ text: text(160).min(1), href: safeUrl })).max(5),
    bg: hexColor,
    fg: hexColor,
    dismissible: z.boolean(),
    rotateSeconds: z.number().int().min(3).max(30),
  }),
  mega: z.array(megaEntry).max(10),
  showSearch: z.boolean(),
  showAccount: z.boolean(),
  showCart: z.boolean(),
  showCountrySwitcher: z.boolean(),
  style: z.strictObject({
    bg: hexColor,
    fg: hexColor,
    border: z.boolean(),
    shadow: z.enum(["none", "sm", "md"]),
    height: z.number().int().min(48).max(120),
    font: z.enum(["inherit", "sans", "serif", "mono"]),
    uppercaseMenu: z.boolean(),
    /** Only used when layout === "side". Which edge the sidebar is pinned to, and its width in px. */
    sidePosition: z.enum(["left", "right"]).default("left"),
    sideWidth: z.number().int().min(180).max(360).default(240),
  }),
  mobileMenu: z.enum(["drawer", "fullscreen", "dropdown"]),
});
export type HeaderConfig = z.infer<typeof headerConfigSchema>;

/** Used until the merchant saves a header: text logo, menu on the right, and the search, account and cart links every shopper needs. */
export const DEFAULT_HEADER: HeaderConfig = {
  layout: "logo-left",
  menuPosition: "right",
  sticky: true,
  transparentOverHero: false,
  logo: { imageUrl: "", text: "Store", height: 32 },
  announcement: { enabled: false, messages: [], bg: "", fg: "", dismissible: true, rotateSeconds: 6 },
  mega: [],
  showSearch: true,
  showAccount: true,
  showCart: true,
  showCountrySwitcher: false,
  style: { bg: "", fg: "", border: true, shadow: "none", height: 64, font: "inherit", uppercaseMenu: false, sidePosition: "left", sideWidth: 240 },
  mobileMenu: "drawer",
};

export type HeaderPreset = { id: string; name: string; description: string; apply: (base: HeaderConfig) => HeaderConfig };
type HeaderPatch = Partial<Omit<HeaderConfig, "style">> & { style?: Partial<HeaderConfig["style"]> };
const merge = (base: HeaderConfig, p: HeaderPatch): HeaderConfig => ({ ...base, ...p, style: { ...base.style, ...(p.style ?? {}) } });

export const HEADER_PRESETS: HeaderPreset[] = [
  {
    id: "minimal",
    name: "Minimal",
    description: "Centered logo, light border, lots of air.",
    apply: (b) =>
      merge(b, { layout: "logo-center", menuPosition: "left", showSearch: true, showCart: true, style: { border: true, shadow: "none", height: 64, uppercaseMenu: false } }),
  },
  {
    id: "classic",
    name: "Classic",
    description: "Logo left, menu right, sticky with a soft shadow.",
    apply: (b) =>
      merge(b, { layout: "logo-left", menuPosition: "right", sticky: true, showSearch: true, showAccount: true, showCart: true, style: { border: false, shadow: "sm", height: 64 } }),
  },
  {
    id: "bold",
    name: "Bold",
    description: "Dark text, uppercase menu, shadow and an announcement strip.",
    apply: (b) =>
      merge(
        {
          ...b,
          announcement: {
            ...b.announcement,
            enabled: true,
            bg: "#111111",
            fg: "#ffffff",
            messages: b.announcement.messages.length ? b.announcement.messages : [{ text: "Free shipping on orders over 999", href: "" }],
          },
        },
        {
          layout: "logo-left",
          menuPosition: "center",
          sticky: true,
          showSearch: true,
          showAccount: true,
          showCart: true,
          style: { bg: "#ffffff", fg: "#111111", border: false, shadow: "md", height: 72, uppercaseMenu: true },
        },
      ),
  },
];

/** Tolerant parser: invalid stored data yields null (caller then uses defaults). */
export function parseHeaderConfig(v: unknown): HeaderConfig | null {
  // Migration: configs saved before mega-menu/side-header/mobile-menu-style support lack
  // layout/mega/mobileMenu. Fill them in with their defaults before validating, so old
  // configs keep their real customizations instead of silently reverting to DEFAULT_HEADER.
  let migrated = v;
  if (v && typeof v === "object" && !Array.isArray(v)) {
    const o = v as Record<string, unknown>;
    migrated = {
      layout: "logo-left",
      mega: [],
      mobileMenu: "drawer",
      ...o,
    };
  }
  const r = headerConfigSchema.safeParse(migrated);
  return r.success ? r.data : null;
}
