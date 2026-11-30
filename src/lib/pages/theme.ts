import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/lib/db";
import { DEFAULT_THEME, THEME_SLUG, parseTheme, type ThemeSettings } from "./theme-shared";

export * from "./theme-shared";

/** Theme settings (stored in the PageLayout row CUSTOM_PAGE "__theme-settings"). Cached, tag "theme"; never throws. */
export async function getThemeSettings(): Promise<ThemeSettings> {
  "use cache";
  cacheTag("theme");
  cacheLife("minutes");
  try {
    const row = await db.pageLayout.findUnique({
      where: { type_slug: { type: "CUSTOM_PAGE", slug: THEME_SLUG } },
      select: { jsonBlocks: true },
    });
    return row ? parseTheme(row.jsonBlocks) : { ...DEFAULT_THEME };
  } catch (e) {
    console.error("getThemeSettings failed", e);
    return { ...DEFAULT_THEME };
  }
}
