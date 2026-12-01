"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { audit, ForbiddenError, requirePermission } from "@/lib/guard";
import { limitBy } from "@/lib/rate-limit";
import { getSetting, setSetting, settingTag } from "@/lib/settings/store";
import { ANNOUNCEMENT_KEY, announcementSchema, parseAnnouncementConfig, type AnnouncementConfig } from "@/lib/site/announcement";
import { HEADER_KEY } from "@/lib/site/header-schema";

export type SaveResult = { ok: true; config: AnnouncementConfig } | { ok: false; error: string };

async function guard() {
  try {
    return await requirePermission("settings:manage");
  } catch (e) {
    if (e instanceof ForbiddenError) return requirePermission("pages:write");
    throw e;
  }
}

/** Publishes the announcement bar immediately. Also used by Undo (re-saving the previous version). */
export async function saveAnnouncement(input: unknown, kind: "save" | "undo" = "save"): Promise<SaveResult> {
  const user = await guard();
  if (!(await limitBy("announcement-save", user.id ?? "anon", 60, 60))) return { ok: false, error: "Too many saves. Wait a moment and try again." };
  const parsed = announcementSchema.safeParse(input);
  if (!parsed.success) {
    const i = parsed.error.issues[0];
    return { ok: false, error: i?.message ?? "Something is not right. Check your messages and try again." };
  }
  const before = await getSetting<AnnouncementConfig | null>(ANNOUNCEMENT_KEY, parseAnnouncementConfig, null);
  await setSetting(ANNOUNCEMENT_KEY, parsed.data);
  revalidateTag(settingTag(ANNOUNCEMENT_KEY), "max");
  revalidateTag(settingTag(HEADER_KEY), "max");
  revalidateTag("navigation", "max");
  revalidatePath("/", "layout");
  await audit(user.id ?? null, kind === "undo" ? "design.announcement.undo" : "design.announcement.save", { type: "StoreSetting", id: ANNOUNCEMENT_KEY }, {
    enabled: parsed.data.enabled,
    messages: parsed.data.messages.length,
    wasEnabled: before?.enabled ?? null,
  });
  return { ok: true, config: parsed.data };
}
