import { BLOCK_TEMPLATES, PAYMENT_ICONS, SOCIAL_NETWORKS, type FooterBlock, type FooterConfig, type PaymentIcon, type SocialNetwork } from "./footer-schema";
import { moveInArray } from "./header-editor";

/** Pure helpers for the footer designer. */

export const MAX_COLUMNS = 6;

/** The visual "Add column" list. social/payments are rows under the columns, not columns, so they select that part instead. */
export type ColumnKind = { id: "links" | "menu" | "richtext" | "newsletter" | "contact" | "social" | "payments"; label: string; description: string };
export const COLUMN_KINDS: ColumnKind[] = [
  { id: "links", label: "Links", description: "A short list of links you choose" },
  { id: "menu", label: "Your footer menu", description: "Shows the menu you edit under Navigation" },
  { id: "richtext", label: "About text", description: "A few lines about your store" },
  { id: "newsletter", label: "Newsletter signup", description: "Collect email addresses" },
  { id: "contact", label: "Contact details", description: "Address, email, phone and hours" },
  { id: "social", label: "Social icons", description: "Links to your social profiles" },
  { id: "payments", label: "Payment icons", description: "Show the payment methods you accept" },
];

export function blockLabel(b: FooterBlock): string {
  const kind = COLUMN_KINDS.find((k) => k.id === b.type)?.label ?? "Column";
  return b.title ? `${b.title} (${kind.toLowerCase()})` : kind;
}

export function addColumn(cfg: FooterConfig, type: FooterBlock["type"]): FooterConfig {
  if (cfg.columns.length >= MAX_COLUMNS) return cfg;
  return { ...cfg, columns: [...cfg.columns, structuredClone(BLOCK_TEMPLATES[type])] };
}
export const removeColumn = (cfg: FooterConfig, i: number): FooterConfig => ({ ...cfg, columns: cfg.columns.filter((_, idx) => idx !== i) });
export const moveColumn = (cfg: FooterConfig, from: number, to: number): FooterConfig => ({ ...cfg, columns: moveInArray(cfg.columns, from, to) });

/** Changes a column's type but keeps its heading. */
export function changeColumnType(cfg: FooterConfig, i: number, type: FooterBlock["type"]): FooterConfig {
  const cur = cfg.columns[i];
  if (!cur || cur.type === type) return cfg;
  const next = { ...structuredClone(BLOCK_TEMPLATES[type]), title: cur.title || BLOCK_TEMPLATES[type].title } as FooterBlock;
  return { ...cfg, columns: cfg.columns.map((c, idx) => (idx === i ? next : c)) };
}

export const DEFAULT_PAYMENTS: PaymentIcon[] = ["visa", "mastercard", "upi"];
/** Turns "payment icons" on by seeding a sensible default when none are chosen. */
export const ensurePayments = (cfg: FooterConfig): FooterConfig => (cfg.payments.length ? cfg : { ...cfg, payments: [...DEFAULT_PAYMENTS] });
export function togglePayment(cfg: FooterConfig, p: PaymentIcon): FooterConfig {
  const has = cfg.payments.includes(p);
  return { ...cfg, payments: PAYMENT_ICONS.filter((x) => (x === p ? !has : cfg.payments.includes(x))) };
}

export const SOCIAL_HOSTS: Record<SocialNetwork, string> = {
  instagram: "instagram.com/",
  facebook: "facebook.com/",
  x: "x.com/",
  youtube: "youtube.com/",
  linkedin: "linkedin.com/",
  whatsapp: "wa.me/",
  pinterest: "pinterest.com/",
};

/** Accepts "instagram.com/me", "https://..." or a bare handle and returns an https URL (or "" when blank). */
export function normalizeSocialUrl(network: SocialNetwork, raw: string): string {
  const s = raw.trim();
  if (!s) return "";
  if (/^https:\/\//i.test(s)) return s;
  if (/^http:\/\//i.test(s)) return `https://${s.slice(7)}`;
  if (/^[\w-]+(\.[\w-]+)+\//.test(s) || /^[\w-]+\.[a-z]{2,}$/i.test(s)) return `https://${s}`;
  if (/^[a-z][a-z0-9+.-]*:/i.test(s)) return s;
  const handle = s.replace(/^@/, "");
  return /^[\w.-]+$/.test(handle) ? `https://${SOCIAL_HOSTS[network]}${handle}` : s;
}

export const countSocial = (cfg: FooterConfig): number => SOCIAL_NETWORKS.filter((n) => cfg.social[n].trim() !== "").length;

/** Appends the {year} token (the storefront replaces it with the current year). */
export const withYearToken = (s: string): string => (/\{year\}/i.test(s) ? s : `${s}${s && !s.endsWith(" ") ? " " : ""}{year}`.slice(0, 200));
