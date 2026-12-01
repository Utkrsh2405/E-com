import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/lib/db";
import {
  COLLECTION_TEMPLATE_IDS,
  DESIGN_DEFAULTS_SLUG,
  FALLBACK_DEFAULTS,
  PRODUCT_TEMPLATE_IDS,
  type DesignDefaults,
} from "./constants";

/** Global default template ids. Cached, tagged "design"; always returns valid ids (falls back to "default"). */
export async function getDesignDefaults(): Promise<DesignDefaults> {
  "use cache";
  cacheTag("design");
  cacheLife("minutes");
  try {
    const row = await db.pageLayout.findUnique({
      where: { type_slug: { type: "CUSTOM_PAGE", slug: DESIGN_DEFAULTS_SLUG } },
      select: { jsonBlocks: true },
    });
    const j = row?.jsonBlocks && typeof row.jsonBlocks === "object" && !Array.isArray(row.jsonBlocks)
      ? (row.jsonBlocks as Record<string, unknown>)
      : {};
    const p = (PRODUCT_TEMPLATE_IDS as readonly string[]).includes(j.product as string) ? (j.product as DesignDefaults["product"]) : "default";
    const c = (COLLECTION_TEMPLATE_IDS as readonly string[]).includes(j.collection as string) ? (j.collection as DesignDefaults["collection"]) : "default";
    return { product: p, collection: c };
  } catch {
    return { ...FALLBACK_DEFAULTS };
  }
}

export { setDesignDefaults } from "./actions";
