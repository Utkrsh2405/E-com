import { cacheLife, cacheTag } from "next/cache";
import { getSetting, settingTag } from "@/lib/settings/store";
import { readHeaderEnvelope } from "./config";
import { ANNOUNCEMENT_KEY, DEFAULT_ANNOUNCEMENT, legacyToConfig, parseAnnouncementConfig, type AnnouncementConfig } from "./announcement";
import { HEADER_KEY } from "./header-schema";

/** Uncached read for the admin editor. `source` says where the values came from. */
export async function readAnnouncement(): Promise<{ config: AnnouncementConfig; source: "saved" | "legacy" | "empty" }> {
  const saved = await getSetting<AnnouncementConfig | null>(ANNOUNCEMENT_KEY, parseAnnouncementConfig, null);
  if (saved) return { config: saved, source: "saved" };
  try {
    const legacy = (await readHeaderEnvelope()).published?.announcement;
    if (legacy && legacy.messages.length) return { config: legacyToConfig(legacy), source: "legacy" };
  } catch {
    /* fall through */
  }
  return { config: DEFAULT_ANNOUNCEMENT, source: "empty" };
}

/** Storefront reader: the saved config, or null when none exists yet (the legacy header bar then keeps working). */
export async function getAnnouncementConfig(): Promise<AnnouncementConfig | null> {
  "use cache";
  cacheTag(settingTag(ANNOUNCEMENT_KEY), settingTag(HEADER_KEY), "navigation");
  cacheLife("hours");
  return getSetting<AnnouncementConfig | null>(ANNOUNCEMENT_KEY, parseAnnouncementConfig, null);
}
