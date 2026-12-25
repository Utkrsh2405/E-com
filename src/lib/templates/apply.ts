import { z } from "zod";
import { FALLBACK_ITEMS, MAX_ITEMS, type NavItem } from "@/lib/navigation/schema";
import type { FooterConfig } from "@/lib/site/footer-schema";
import type { HeaderConfig } from "@/lib/site/header-schema";
import { PAGE_LABEL, TEMPLATE_PAGES, type TemplatePage, type TemplateSpec } from "./types";

/** Pure rules for applying a template and going back. The database work is in actions.ts. */
export const BACKUPS_KEY = "template-backups";
export const MAX_BACKUPS = 5;

export const applySchema = z.object({
  id: z.string().min(1).max(40),
  pages: z.array(z.enum(TEMPLATE_PAGES)).max(TEMPLATE_PAGES.length),
  /** Colors, fonts and buttons, plus the header and footer look. */
  look: z.boolean(),
});
export type ApplyInput = z.infer<typeof applySchema>;

const pageSlug = (p: TemplatePage) => (p === "home" ? null : p);

/** The template's header look on the merchant's own header: logo, search, account, mega menus and announcement stay. */
export const headerWithTemplate = (cur: HeaderConfig, t: TemplateSpec): HeaderConfig => ({
  ...cur,
  layout: t.header.layout,
  menuPosition: t.header.menuPosition,
  transparentOverHero: false,
  style: { ...cur.style, border: false, shadow: "none", height: 64, font: "inherit", uppercaseMenu: false, ...t.header.style },
});
export const footerWithTemplate = (cur: FooterConfig, t: TemplateSpec): FooterConfig => ({ ...cur, style: { ...cur.style, bg: t.theme.colors.secondary, fg: "#ffffff", border: false } });

const MENU_PAGES: Record<"header" | "footer", TemplatePage[]> = { header: ["about", "contact"], footer: ["about", "contact", "faq", "shipping-returns"] };

/** Adds links to the chosen pages that the menu doesn't have yet (same address or same name). Never removes or reorders. */
export function addMenuLinks(saved: NavItem[] | null, handle: "header" | "footer", pages: readonly TemplatePage[]): { items: NavItem[]; added: NavItem[] } {
  const base = saved?.length ? saved : FALLBACK_ITEMS.filter((i) => i.href !== "/cart");
  const every = base.flatMap((i) => [i, ...(i.children ?? [])]);
  const added = MENU_PAGES[handle]
    .filter((p) => pages.includes(p))
    .map((p) => ({ label: PAGE_LABEL[p], href: `/pages/${p}` }))
    .filter((l) => !every.some((i) => i.href === l.href || i.label.trim().toLowerCase().startsWith(l.label.toLowerCase())))
    .slice(0, Math.max(0, MAX_ITEMS - every.length));
  return { items: [...base, ...added], added };
}
/** Undo for addMenuLinks: takes out only the links it added, so later menu edits survive. */
export const removeMenuLinks = (items: NavItem[], added: readonly NavItem[]): NavItem[] => items.filter((i) => i.children?.length || !added.some((a) => a.href === i.href && a.label === i.label));

const navLink = z.object({ label: z.string(), href: z.string() });
const pageBackup = z.object({
  slug: z.string().nullable(),
  /** Null: the page did not exist before. */
  before: z.object({ blocks: z.array(z.unknown()), published: z.boolean(), draft: z.array(z.unknown()).nullable() }).nullable(),
});
const backupSchema = z.object({
  id: z.string(),
  at: z.string(),
  by: z.string().nullable(),
  template: z.string(),
  pages: z.array(pageBackup),
  /** Null when the look was not changed. Inside it, null means "nothing was saved before". */
  look: z.object({ theme: z.unknown(), header: z.unknown(), footer: z.unknown() }).nullable(),
  menus: z.array(z.object({ handle: z.enum(["header", "footer"]), existed: z.boolean(), added: z.array(navLink) })),
});
export type TemplateBackup = z.infer<typeof backupSchema>;

/** Newest first; entries that can't be read are dropped, so one bad entry never blocks the page. */
export function parseBackups(raw: unknown): TemplateBackup[] {
  const list = (raw as { items?: unknown } | null)?.items;
  return Array.isArray(list) ? list.flatMap((x) => { const r = backupSchema.safeParse(x); return r.success ? [r.data] : []; }).slice(0, MAX_BACKUPS) : [];
}

export { pageSlug };
