"use server";

import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit, requirePermission } from "@/lib/guard";
import { COLLECTION_TEMPLATE_IDS, DESIGN_DEFAULTS_SLUG, PRODUCT_TEMPLATE_IDS } from "./constants";

const schema = z.object({
  product: z.enum(PRODUCT_TEMPLATE_IDS),
  collection: z.enum(COLLECTION_TEMPLATE_IDS),
});

export type DesignState = { ok?: boolean; error?: string } | undefined;

/** Saves global default templates. Permission: pages:write. */
export async function setDesignDefaults(input: unknown): Promise<DesignState> {
  const user = await requirePermission("pages:write");
  const res = schema.safeParse(input);
  if (!res.success) return { error: "Invalid template selection" };
  const blocks = res.data;
  const row = await db.pageLayout.upsert({
    where: { type_slug: { type: "CUSTOM_PAGE", slug: DESIGN_DEFAULTS_SLUG } },
    create: { type: "CUSTOM_PAGE", slug: DESIGN_DEFAULTS_SLUG, templateId: "default", jsonBlocks: blocks, isPublished: false },
    update: { jsonBlocks: blocks, isPublished: false },
    select: { id: true },
  });
  await audit(user.id, "design.defaults.update", { type: "PageLayout", id: row.id }, blocks);
  updateTag("design");
  updateTag("products");
  updateTag("collections");
  revalidatePath("/admin/design");
  return { ok: true };
}

/** Form-action wrapper for the admin page. */
export async function saveDesignDefaultsForm(_prev: DesignState, fd: FormData): Promise<DesignState> {
  return setDesignDefaults({ product: fd.get("product"), collection: fd.get("collection") });
}
