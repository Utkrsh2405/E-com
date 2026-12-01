import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/lib/db";
import { PAGE_SLUG_RE } from "./schema";
import { DEFAULT_PAGE_SETTINGS, metaRowSlug, parsePageSettings, type PageSettings } from "./settings-shared";

export * from "./settings-shared";

/**
 * Public read of a page's SEO settings. `null` = the home page. Cached; tags "pages" and "page:<slug>" ("page:home" for HOME),
 * the same tags the page actions already revalidate. Never throws; unknown / invalid slugs return the defaults.
 */
export async function getPageSettings(slug: string | null): Promise<PageSettings> {
  "use cache";
  cacheTag("pages", `page:${slug ?? "home"}`);
  cacheLife("minutes");
  if (slug !== null && (!PAGE_SLUG_RE.test(slug) || slug.length > 100)) return { ...DEFAULT_PAGE_SETTINGS };
  try {
    const row = await db.pageLayout.findUnique({
      where: { type_slug: { type: "CUSTOM_PAGE", slug: metaRowSlug(slug) } },
      select: { jsonBlocks: true },
    });
    return row ? parsePageSettings(row.jsonBlocks) : { ...DEFAULT_PAGE_SETTINGS };
  } catch (e) {
    console.error("getPageSettings failed", e);
    return { ...DEFAULT_PAGE_SETTINGS };
  }
}
