import { z } from "zod";
import { isSafeUrl } from "@/lib/blog/schema";

export const HANDLES = ["header", "footer"] as const;
export type Handle = (typeof HANDLES)[number];
export const MAX_ITEMS = 50;

/** Relative path ("/x"), "#anchor" or https URL only. No javascript:/data:/mailto. */
export function isSafeNavHref(h: string): boolean {
  return isSafeUrl(h) && !/^mailto:/i.test(h.trim());
}

const label = z.string().trim().min(1, "Label required").max(80);
const href = z.string().trim().max(2048).refine(isSafeNavHref, "Must be a relative path or https URL");

export type NavChild = { label: string; href: string };
export type NavItem = { label: string; href: string; children?: NavChild[] };

const childSchema = z.strictObject({ label, href });
const itemSchema = z.strictObject({ label, href, children: z.array(childSchema).max(MAX_ITEMS).optional() });

export const navItemsSchema = z
  .array(itemSchema)
  .max(MAX_ITEMS)
  .superRefine((items, ctx) => {
    const total = items.reduce((n, i) => n + 1 + (i.children?.length ?? 0), 0);
    if (total > MAX_ITEMS) ctx.addIssue({ code: "custom", message: `At most ${MAX_ITEMS} items in total` });
  });

export const handleSchema = z.enum(HANDLES);

export const FALLBACK_ITEMS: NavItem[] = [
  { label: "Home", href: "/" },
  { label: "Products", href: "/products" },
  { label: "Collections", href: "/collections" },
  { label: "Blog", href: "/blog" },
  { label: "Cart", href: "/cart" },
];
/** Default header menu without its Cart link, for headers that already show the cart icon. A menu the merchant saved is returned as is. */
export function withoutDefaultCart(items: NavItem[], showsCartIcon: boolean): NavItem[] {
  const isDefault = items.length === FALLBACK_ITEMS.length && items.every((i, n) => i.href === FALLBACK_ITEMS[n].href && i.label === FALLBACK_ITEMS[n].label);
  return showsCartIcon && isDefault ? items.filter((i) => i.href !== "/cart") : items;
}
export const fallbackFor = (h: Handle): NavItem[] => (h ? FALLBACK_ITEMS : FALLBACK_ITEMS);
