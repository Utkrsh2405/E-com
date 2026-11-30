import { MAX_ITEMS, type NavChild, type NavItem } from "@/lib/navigation/schema";
import type { FooterConfig } from "./footer-schema";
import type { HeaderConfig } from "./header-schema";

/** Pure helpers behind the click-to-edit header/footer designer (no React, no server imports). */

/* ---------- Document: everything the designer edits at once ---------- */
export type DesignDoc = { header: HeaderConfig; footer: FooterConfig; headerMenu: NavItem[]; footerMenu: NavItem[] };

/* ---------- Regions (what you can click in the preview) ---------- */
export type Tab = "header" | "footer";
export type PanelRef =
  | { tab: "header"; panel: "logo" | "menu" | "search" | "icons" | "country" | "announcement" | "look" }
  | { tab: "footer"; panel: "column"; index: number }
  | { tab: "footer"; panel: "social" | "payments" | "copyright" | "look" };

const HEADER_REGIONS = ["logo", "menu", "search", "icons", "country", "announcement", "look"] as const;
const FOOTER_REGIONS = ["social", "payments", "copyright", "look"] as const;

/** Maps a data-region attribute (from the preview DOM) to the panel it opens. Unknown values give null. */
export function regionToPanel(region: string | null | undefined, tab: Tab): PanelRef | null {
  if (!region) return null;
  if (tab === "header") {
    return (HEADER_REGIONS as readonly string[]).includes(region) ? ({ tab, panel: region } as PanelRef) : null;
  }
  const m = /^column:(\d{1,2})$/.exec(region);
  if (m) return { tab, panel: "column", index: Number(m[1]) };
  return (FOOTER_REGIONS as readonly string[]).includes(region) ? ({ tab, panel: region } as PanelRef) : null;
}

/** Inverse of regionToPanel: the data-region value to highlight in the preview. */
export function panelToRegion(p: PanelRef | null): string | null {
  if (!p) return null;
  return p.panel === "column" ? `column:${p.index}` : p.panel;
}

export const PANEL_TITLES: Record<string, string> = {
  logo: "Logo",
  menu: "Menu",
  search: "Search",
  icons: "Account and cart icons",
  country: "Country picker",
  announcement: "Announcement bar",
  look: "Look and feel",
  column: "Column",
  social: "Social icons",
  payments: "Payment icons",
  copyright: "Copyright",
};

export type QuickStep = { id: string; label: string; hint: string; tab: Tab; region: string | null; href?: string };
export const QUICK_STEPS: QuickStep[] = [
  { id: "logo", label: "Add your logo", hint: "Upload an image or type your store name", tab: "header", region: "logo" },
  { id: "menu", label: "Edit your menu", hint: "Add, rename and reorder links", tab: "header", region: "menu" },
  { id: "social", label: "Add social links", hint: "Instagram, Facebook and more", tab: "footer", region: "social" },
  { id: "look", label: "Pick a look", hint: "Start from a ready-made style", tab: "header", region: "look" },
  { id: "announcement", label: "Announcement bar", hint: "Share a sale or shipping offer", tab: "header", region: "announcement", href: "/admin/design/announcement" },
];

/* ---------- Logo size in plain words ---------- */
export const LOGO_SIZES = [
  { id: "small", label: "Small", height: 24 },
  { id: "medium", label: "Medium", height: 32 },
  { id: "large", label: "Large", height: 48 },
] as const;
export function nearestLogoSize(height: number): (typeof LOGO_SIZES)[number]["id"] {
  let best: (typeof LOGO_SIZES)[number] = LOGO_SIZES[1];
  for (const s of LOGO_SIZES) if (Math.abs(s.height - height) < Math.abs(best.height - height)) best = s;
  return best.id;
}

/* ---------- Menu editing (immutable) ---------- */
export function moveInArray<T>(arr: readonly T[], from: number, to: number): T[] {
  const out = arr.slice();
  if (from === to || from < 0 || from >= out.length) return out;
  const t = Math.max(0, Math.min(out.length - 1, to));
  const [x] = out.splice(from, 1);
  out.splice(t, 0, x);
  return out;
}

export const countMenuItems = (items: readonly NavItem[]): number => items.reduce((n, i) => n + 1 + (i.children?.length ?? 0), 0);
export const canAddMenuItem = (items: readonly NavItem[]): boolean => countMenuItems(items) < MAX_ITEMS;

export function addMenuItem(items: readonly NavItem[], item: NavItem): NavItem[] {
  return canAddMenuItem(items) ? [...items, { label: item.label, href: item.href }] : items.slice();
}
export function updateMenuItem(items: readonly NavItem[], i: number, patch: Partial<Pick<NavItem, "label" | "href">>): NavItem[] {
  return items.map((it, idx) => (idx === i ? { ...it, ...patch } : it));
}
export const removeMenuItem = (items: readonly NavItem[], i: number): NavItem[] => items.filter((_, idx) => idx !== i);
export const moveMenuItem = (items: readonly NavItem[], from: number, to: number): NavItem[] => moveInArray(items, from, to);

/** "Add dropdown": adds a first sub-item under an item. */
export function addMenuChild(items: readonly NavItem[], i: number, child: NavChild = { label: "New link", href: "/" }): NavItem[] {
  if (!canAddMenuItem(items)) return items.slice();
  return items.map((it, idx) => (idx === i ? { ...it, children: [...(it.children ?? []), child] } : it));
}
export function updateMenuChild(items: readonly NavItem[], i: number, c: number, patch: Partial<NavChild>): NavItem[] {
  return items.map((it, idx) => (idx === i && it.children ? { ...it, children: it.children.map((ch, ci) => (ci === c ? { ...ch, ...patch } : ch)) } : it));
}
export function removeMenuChild(items: readonly NavItem[], i: number, c: number): NavItem[] {
  return items.map((it, idx) => {
    if (idx !== i || !it.children) return it;
    const children = it.children.filter((_, ci) => ci !== c);
    return children.length ? { ...it, children } : { label: it.label, href: it.href };
  });
}
export function moveMenuChild(items: readonly NavItem[], i: number, from: number, to: number): NavItem[] {
  return items.map((it, idx) => (idx === i && it.children ? { ...it, children: moveInArray(it.children, from, to) } : it));
}

/* ---------- "Where does it go?" destinations ---------- */
export const URL_CHOICE = "__url__";
export type Destination = { value: string; label: string; group: "Pages" | "Collections" | "Custom pages" };
export const BASE_DESTINATIONS: Destination[] = [
  { value: "/", label: "Home", group: "Pages" },
  { value: "/products", label: "All products", group: "Pages" },
  { value: "/collections", label: "All collections", group: "Pages" },
  { value: "/blog", label: "Blog", group: "Pages" },
  { value: "/cart", label: "Cart", group: "Pages" },
];
export function buildDestinations(collections: { title: string; slug: string }[], pages: { title: string; slug: string }[]): Destination[] {
  return [
    ...BASE_DESTINATIONS,
    ...collections.map((c) => ({ value: `/collections/${c.slug}`, label: c.title, group: "Collections" as const })),
    ...pages.map((p) => ({ value: `/pages/${p.slug}`, label: p.title, group: "Custom pages" as const })),
  ];
}
/** The select value for a stored href: itself if it is a known destination, else the web-address choice. */
export const destinationChoice = (href: string, dests: readonly Destination[]): string => (dests.some((d) => d.value === href) ? href : URL_CHOICE);

/** Friendly auto-prefix for the web-address box: "example.com/x" becomes "https://example.com/x". */
export function normalizeWebAddress(raw: string): string {
  const s = raw.trim();
  if (!s || s.startsWith("/") || s.startsWith("#") || /^https:\/\//i.test(s)) return s;
  if (/^http:\/\//i.test(s)) return `https://${s.slice(7)}`;
  if (/^[a-z][a-z0-9+.-]*:/i.test(s)) return s; // javascript:, mailto: ... left as typed; validation rejects them
  return `https://${s}`;
}

/* ---------- Human validation messages ---------- */
const FIELD_NAMES: [RegExp, string][] = [
  [/^logo\.text/, "Store name"],
  [/^logo\.imageUrl/, "Logo image"],
  [/^social\.(\w+)/, "$1 link"],
  [/^copyright/, "Copyright text"],
  [/^columns\.(\d+)\.title/, "Column $1 title"],
  [/^columns\.(\d+)\.email/, "Column $1 email"],
  [/^columns\.(\d+)\.phone/, "Column $1 phone number"],
  [/^columns\.(\d+)\.links\.(\d+)\.href/, "Column $1, link $2 address"],
  [/^columns\.(\d+)\.links\.(\d+)\.label/, "Column $1, link $2 name"],
  [/^columns\.(\d+)/, "Column $1"],
  [/^legalLinks\.(\d+)\.href/, "Legal link $1 address"],
  [/^legalLinks\.(\d+)\.label/, "Legal link $1 name"],
  [/^style\.bg/, "Background colour"],
  [/^style\.fg/, "Text colour"],
];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function humanizeIssue(path: readonly PropertyKey[], message: string): string {
  const p = path.map(String).join(".");
  let name = "";
  for (const [re, label] of FIELD_NAMES) {
    const m = re.exec(p);
    if (m) {
      name = label.replace(/\$(\d)/g, (_, n) => (/^\d+$/.test(m[Number(n)] ?? "") ? String(Number(m[Number(n)]) + 1) : (m[Number(n)] ?? "")));
      break;
    }
  }
  const msg = /Must be an https URL/i.test(message)
    ? "needs to start with https:// (or be a page like /products)"
    : /Social links must be https/i.test(message)
      ? "needs to start with https://"
      : /Use a #rrggbb/i.test(message)
        ? "is not a valid colour"
        : /Invalid email/i.test(message)
          ? "does not look like an email address"
          : /Invalid phone/i.test(message)
            ? "does not look like a phone number"
            : /Label required/i.test(message)
              ? "can't be empty"
              : /URL required/i.test(message)
                ? "needs an address"
                : /Too big|at most|<=/i.test(message)
                  ? "is too long"
                  : message.charAt(0).toLowerCase() + message.slice(1);
  return name ? `${cap(name)} ${msg}.` : `${cap(msg)}.`;
}

/* ---------- Change summary for the publish confirmation ---------- */
const sig = (v: unknown) => JSON.stringify(v);
const menuSig = (i: NavItem) => sig([i.label, i.href, i.children ?? []]);

/** How many top-level menu items were added, removed or edited (a pure reorder counts as 1). */
export function countMenuChanges(before: readonly NavItem[], after: readonly NavItem[]): number {
  const a = before.map(menuSig);
  const b = after.map(menuSig);
  if (a.join("|") === b.join("|")) return 0;
  const left = new Map<string, number>();
  for (const s of a) left.set(s, (left.get(s) ?? 0) + 1);
  let unchanged = 0;
  for (const s of b) {
    const n = left.get(s) ?? 0;
    if (n > 0) {
      left.set(s, n - 1);
      unchanged++;
    }
  }
  return Math.max(1, Math.max(a.length, b.length) - unchanged);
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function summarizeChanges(before: DesignDoc, after: DesignDoc): string[] {
  const out: string[] = [];
  const bh = before.header;
  const ah = after.header;
  if (sig(bh.logo) !== sig(ah.logo)) out.push("logo");
  const hm = countMenuChanges(before.headerMenu, after.headerMenu);
  if (hm) out.push(plural(hm, "header menu item", "header menu items"));
  if (sig([bh.menuPosition, bh.mobileMenu]) !== sig([ah.menuPosition, ah.mobileMenu])) out.push("menu layout");
  if (bh.showSearch !== ah.showSearch) out.push("search");
  if (bh.showAccount !== ah.showAccount || bh.showCart !== ah.showCart) out.push("account and cart icons");
  if (bh.showCountrySwitcher !== ah.showCountrySwitcher) out.push("country picker");
  if (sig(bh.announcement) !== sig(ah.announcement)) out.push("announcement bar");
  if (sig([bh.layout, bh.sticky, bh.transparentOverHero, bh.style]) !== sig([ah.layout, ah.sticky, ah.transparentOverHero, ah.style])) out.push("header look");
  const bf = before.footer;
  const af = after.footer;
  if (sig(bf.columns) !== sig(af.columns)) out.push("footer columns");
  const fm = countMenuChanges(before.footerMenu, after.footerMenu);
  if (fm) out.push(plural(fm, "footer menu item", "footer menu items"));
  if (sig(bf.social) !== sig(af.social)) out.push("social links");
  if (sig(bf.payments) !== sig(af.payments)) out.push("payment icons");
  if (bf.copyright !== af.copyright || sig(bf.legalLinks) !== sig(af.legalLinks) || bf.backToTop !== af.backToTop) out.push("copyright and legal links");
  if (sig(bf.style) !== sig(af.style)) out.push("footer look");
  return out;
}

export function describeChanges(list: readonly string[]): string {
  return list.length ? `You changed: ${list.join(", ")}` : "No changes to publish";
}
