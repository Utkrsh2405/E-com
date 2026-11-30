"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { audit, requirePermission } from "@/lib/guard";
import { THEME_SLUG, validateTheme, type ThemeSettings } from "./theme-shared";

export type ThemeActionResult = { ok: true; theme: ThemeSettings } | { ok: false; error: string };

/** Validates and stores the global theme settings. Permission: pages:write. */
export async function setThemeSettings(input: unknown): Promise<ThemeActionResult> {
  const user = await requirePermission("pages:write");
  const v = validateTheme(input);
  if (!v.ok) return v;
  const data = v.theme as unknown as Prisma.InputJsonValue;
  const row = await db.pageLayout.upsert({
    where: { type_slug: { type: "CUSTOM_PAGE", slug: THEME_SLUG } },
    create: { type: "CUSTOM_PAGE", slug: THEME_SLUG, templateId: "theme", jsonBlocks: data, isPublished: false },
    update: { jsonBlocks: data },
    select: { id: true },
  });
  await audit(user.id, "theme.update", { type: "PageLayout", id: row.id }, { ...v.theme });
  revalidateTag("theme", "max");
  revalidateTag("pages", "max");
  revalidatePath("/", "layout");
  revalidatePath("/admin/pages");
  return { ok: true, theme: v.theme };
}
