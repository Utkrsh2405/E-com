import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/lib/db";
import type { Block } from "@/components/blocks/registry";
import { DRAFT_MARKER, draftSlugFor, parseStoredBlocks } from "./schema";

export type PublishedPage = { id: string; blocks: Block[] };

/** Public read of the published layout. HOME uses slug null. Tags: "pages", "page:<slug>" ("page:home" for HOME). */
export async function getPublishedPage(type: "HOME" | "CUSTOM_PAGE", slug: string | null): Promise<PublishedPage | null> {
  "use cache";
  cacheTag("pages", `page:${type === "HOME" ? "home" : slug}`);
  cacheLife("minutes");
  try {
    const row = await db.pageLayout.findFirst({
      where: { type, slug: type === "HOME" ? null : slug, isPublished: true, templateId: { not: DRAFT_MARKER } },
      // Deterministic if duplicate HOME rows (slug NULL) ever exist: most recently updated wins, id as tiebreak.
      orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
      select: { id: true, jsonBlocks: true },
    });
    if (!row) return null;
    return { id: row.id, blocks: parseStoredBlocks(row.jsonBlocks) };
  } catch (e) {
    console.error("getPublishedPage failed", e);
    return null;
  }
}

/** Convenience: blocks only (no raw HTML anywhere; blocks are validated structured data). */
export async function getPageBlocksHtmlFree(type: "HOME" | "CUSTOM_PAGE", slug: string | null): Promise<Block[] | null> {
  const p = await getPublishedPage(type, slug);
  return p ? p.blocks : null;
}

export type PageListItem = {
  id: string;
  type: "HOME" | "CUSTOM_PAGE";
  slug: string | null;
  isPublished: boolean;
  hasDraft: boolean;
  updatedAt: Date;
};

export async function listPages(): Promise<PageListItem[]> {
  const rows = await db.pageLayout.findMany({
    where: { type: { in: ["HOME", "CUSTOM_PAGE"] } },
    orderBy: { updatedAt: "desc" },
    take: 500,
    select: { id: true, type: true, slug: true, isPublished: true, templateId: true, updatedAt: true },
  });
  const drafts = new Set(rows.filter((r) => r.templateId === DRAFT_MARKER).map((r) => r.slug));
  return rows
    .filter((r) => r.templateId !== DRAFT_MARKER)
    .map((r) => ({
      id: r.id,
      type: r.type as "HOME" | "CUSTOM_PAGE",
      slug: r.slug,
      isPublished: r.isPublished,
      hasDraft: drafts.has(draftSlugFor(r.id)),
      updatedAt: r.updatedAt,
    }));
}

export type EditorPage = {
  id: string;
  type: "HOME" | "CUSTOM_PAGE";
  slug: string | null;
  isPublished: boolean;
  hasDraft: boolean;
  /** Draft blocks if a draft exists, else the live blocks. */
  blocks: Block[];
};

export async function getPageForEditor(id: string): Promise<EditorPage | null> {
  const live = await db.pageLayout.findUnique({ where: { id } });
  if (!live || live.templateId === DRAFT_MARKER || (live.type !== "HOME" && live.type !== "CUSTOM_PAGE")) return null;
  if (live.slug?.startsWith("__")) return null;
  const draft = await db.pageLayout.findUnique({
    where: { type_slug: { type: live.type, slug: draftSlugFor(live.id) } },
  });
  return {
    id: live.id,
    type: live.type,
    slug: live.slug,
    isPublished: live.isPublished,
    hasDraft: !!draft,
    blocks: parseStoredBlocks(draft ? draft.jsonBlocks : live.jsonBlocks),
  };
}
