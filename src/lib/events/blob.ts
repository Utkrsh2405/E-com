import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";

// Optimistic-concurrency helper for JSON config blobs stored in PageLayout rows (type CUSTOM_PAGE, slug "__webhooks" / "__plugins").
// The schema has no version column, so PageLayout.updatedAt (read earlier) acts as the version token.

const MAX_ATTEMPTS = 4;

export type BlobMutation<R> = { write: false; result: R } | { write: true; value: Prisma.InputJsonValue; result: R };

const isUniqueViolation = (e: unknown) => typeof e === "object" && e !== null && (e as { code?: string }).code === "P2002";

/**
 * Read-modify-write on the blob at `slug`. `mutate` receives the current stored JSON (undefined if the row does not exist)
 * and must be pure/re-runnable: it is re-applied to fresh data when a concurrent writer wins.
 */
export async function updateBlob<R>(slug: string, mutate: (current: unknown) => BlobMutation<R>): Promise<R> {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const row = await db.pageLayout.findUnique({ where: { type_slug: { type: "CUSTOM_PAGE", slug } } });
    const m = mutate(row?.jsonBlocks);
    if (!m.write) return m.result;
    if (!row) {
      try {
        await db.pageLayout.create({ data: { type: "CUSTOM_PAGE", slug, templateId: "__config", jsonBlocks: m.value, isPublished: false } });
        return m.result;
      } catch (e) {
        if (isUniqueViolation(e)) continue; // lost the first-creation race: re-read and re-apply
        throw e;
      }
    }
    const res = await db.pageLayout.updateMany({ where: { id: row.id, updatedAt: row.updatedAt }, data: { jsonBlocks: m.value } });
    if (res.count === 1) return m.result;
  }
  throw new Error("Could not save due to concurrent changes; please retry");
}
