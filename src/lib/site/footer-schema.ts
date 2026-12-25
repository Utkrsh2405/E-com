import { z } from "zod";
import { hexColor, linkSchema, safeUrl } from "./header-schema";

/** Footer designer config (StoreSetting 'footer-config'). Pure module. */
export const FOOTER_KEY = "footer-config";
const text = (n: number) => z.string().trim().max(n);

export const SOCIAL_NETWORKS = ["instagram", "facebook", "x", "youtube", "linkedin", "whatsapp", "pinterest"] as const;
export type SocialNetwork = (typeof SOCIAL_NETWORKS)[number];
export const PAYMENT_ICONS = ["visa", "mastercard", "amex", "rupay", "upi", "paypal", "gpay", "applepay", "cod", "netbanking"] as const;
export type PaymentIcon = (typeof PAYMENT_ICONS)[number];

export const footerBlockSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("menu"), title: text(60), source: z.enum(["footer", "header"]) }),
  z.strictObject({ type: z.literal("links"), title: text(60), links: z.array(linkSchema).max(12) }),
  z.strictObject({ type: z.literal("richtext"), title: text(60), markdown: text(1500) }),
  z.strictObject({ type: z.literal("newsletter"), title: text(60), description: text(200), buttonLabel: text(30) }),
  z.strictObject({
    type: z.literal("contact"),
    title: text(60),
    address: text(300),
    email: z
      .string()
      .trim()
      .max(120)
      .refine((s) => s === "" || /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(s), "Invalid email"),
    phone: z
      .string()
      .trim()
      .max(30)
      .refine((s) => s === "" || /^[+0-9 ()-]{5,30}$/.test(s), "Invalid phone"),
    hours: text(120),
  }),
]);
export type FooterBlock = z.infer<typeof footerBlockSchema>;

const socialUrl = safeUrl.refine((s) => s === "" || s.startsWith("https://"), "Social links must be https URLs");
const socialShape = Object.fromEntries(SOCIAL_NETWORKS.map((n) => [n, socialUrl])) as Record<SocialNetwork, typeof socialUrl>;

export const footerConfigSchema = z.strictObject({
  columns: z.array(footerBlockSchema).max(6),
  social: z.strictObject(socialShape),
  payments: z.array(z.enum(PAYMENT_ICONS)).max(PAYMENT_ICONS.length),
  copyright: text(200),
  legalLinks: z.array(linkSchema).max(6),
  backToTop: z.boolean(),
  style: z.strictObject({ bg: hexColor, fg: hexColor, border: z.boolean(), align: z.enum(["left", "center"]) }),
});
export type FooterConfig = z.infer<typeof footerConfigSchema>;

const emptySocial = Object.fromEntries(SOCIAL_NETWORKS.map((n) => [n, ""])) as Record<SocialNetwork, string>;

/** Equivalent to the original footer: one column rendering the 'footer' navigation menu. */
export const DEFAULT_FOOTER: FooterConfig = {
  columns: [{ type: "menu", title: "", source: "footer" }],
  social: emptySocial,
  payments: [],
  copyright: "© {year} All rights reserved.",
  legalLinks: [],
  backToTop: false,
  style: { bg: "", fg: "", border: true, align: "left" },
};

export type FooterPreset = { id: string; name: string; description: string; apply: (b: FooterConfig) => FooterConfig };
export const FOOTER_PRESETS: FooterPreset[] = [
  {
    id: "minimal",
    name: "Minimal",
    description: "Single menu row, copyright and legal links.",
    apply: (b) => ({
      ...b,
      columns: [{ type: "menu", title: "", source: "footer" }],
      copyright: "© {year} All rights reserved.",
      style: { ...b.style, align: "center", border: true },
    }),
  },
  {
    id: "classic",
    name: "Classic",
    description: "About text, menu, contact and newsletter columns.",
    apply: (b) => ({
      ...b,
      columns: [
        { type: "richtext", title: "About us", markdown: "We make products we are proud of. **Free shipping** on orders over 999." },
        { type: "menu", title: "Shop", source: "footer" },
        { type: "contact", title: "Contact", address: "", email: "", phone: "", hours: "Mon-Sat, 10am-6pm" },
        { type: "newsletter", title: "Stay in touch", description: "New arrivals and offers, no spam.", buttonLabel: "Subscribe" },
      ],
      payments: ["visa", "mastercard", "upi", "rupay", "cod"],
      copyright: "© {year} All rights reserved.",
      backToTop: true,
    }),
  },
  {
    id: "bold",
    name: "Bold",
    description: "Dark footer with newsletter and payment icons.",
    apply: (b) => ({
      ...b,
      columns: [
        { type: "newsletter", title: "Join the list", description: "Get 10% off your first order.", buttonLabel: "Join" },
        { type: "menu", title: "Explore", source: "footer" },
        { type: "contact", title: "Help", address: "", email: "", phone: "", hours: "" },
      ],
      payments: ["visa", "mastercard", "amex", "upi", "gpay", "paypal"],
      copyright: "© {year} All rights reserved.",
      backToTop: true,
      style: { bg: "#111111", fg: "#f5f5f5", border: false, align: "left" },
    }),
  },
];

export const BLOCK_TEMPLATES: Record<FooterBlock["type"], FooterBlock> = {
  menu: { type: "menu", title: "Menu", source: "footer" },
  links: { type: "links", title: "Links", links: [] },
  richtext: { type: "richtext", title: "About", markdown: "" },
  newsletter: { type: "newsletter", title: "Newsletter", description: "", buttonLabel: "Subscribe" },
  contact: { type: "contact", title: "Contact", address: "", email: "", phone: "", hours: "" },
};

export function parseFooterConfig(v: unknown): FooterConfig | null {
  const r = footerConfigSchema.safeParse(v);
  return r.success ? r.data : null;
}

/** Replaces the {year} token only (no other templating). */
export function renderCopyright(s: string, now = new Date()): string {
  return s.replace(/\{year\}/gi, String(now.getUTCFullYear()));
}
