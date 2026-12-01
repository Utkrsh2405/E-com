import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/lib/db";
import { fallbackFor, navItemsSchema, type Handle, type NavItem } from "./schema";

/** Cached menu read (tag "navigation"); re-validated on read so bad stored JSON can never render. */
export async function getMenu(handle: Handle): Promise<NavItem[]> {
  "use cache";
  cacheTag("navigation");
  cacheLife("minutes");
  try {
    const row = await db.navigationMenu.findUnique({ where: { handle }, select: { items: true } });
    const parsed = row ? navItemsSchema.safeParse(row.items) : null;
    return parsed?.success && parsed.data.length ? parsed.data : fallbackFor(handle);
  } catch {
    // Database unavailable: the header/footer must never take the whole storefront down.
    return fallbackFor(handle);
  }
}

/** Uncached, for the admin editor. Null when nothing valid is saved. */
export async function getStoredMenu(handle: Handle): Promise<NavItem[] | null> {
  const row = await db.navigationMenu.findUnique({ where: { handle }, select: { items: true } });
  const parsed = row ? navItemsSchema.safeParse(row.items) : null;
  return parsed?.success ? parsed.data : null;
}
