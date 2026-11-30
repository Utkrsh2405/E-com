"use server";

import { revalidatePath } from "next/cache";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { audit, requirePermission } from "@/lib/guard";
import type { Block } from "@/components/blocks/registry";
import { countBlocks } from "@/components/blocks/tree";
import { getStarter } from "@/components/blocks/starters";
import { codeDigest, flattenBlocks } from "./custom-code";
import { DRAFT_MARKER, draftSlugFor, idSchema, parseStoredBlocks, validateBlocks } from "./schema";
import { gateRestore, isValidPageId, listRevisionMetas, loadLatestOfKind, loadRevision, recordRevision, starterKindWarning, type RevisionMeta } from "./revisions";

export type RevisionResult<T = object> = ({ ok: true; message?: string } & T) | { ok: false; error: string };
const json = (v: unknown) => v as Prisma.InputJsonValue;

async function loadPage(idRaw: string) {
  const id = idSchema.safeParse(idRaw);
  if (!id.success) return null;
  const live = await db.pageLayout.findUnique({ where: { id: id.data } });
  if (!live || live.templateId === DRAFT_MARKER || (live.type !== "HOME" && live.type !== "CUSTOM_PAGE")) return null;
  if (live.slug?.startsWith("__")) return null;
  return live;
}

type User = Awaited<ReturnType<typeof requirePermission>>;

/** Shared: validate, gate, snapshot the current state, write as draft (never publishes). */
async function writeDraft(
  user: User,
  idRaw: string,
  blocksRaw: unknown,
  snapshotLabel: string,
  action: string,
  extra: Record<string, unknown>,
): Promise<RevisionResult<{ blocks: Block[]; pageType: "HOME" | "CUSTOM_PAGE" }>> {
  const live = await loadPage(idRaw);
  if (!live) return { ok: false, error: "Page not found" };
  const v = validateBlocks(blocksRaw);
  if (!v.ok) return v;
  const slug = draftSlugFor(live.id);
  const draft = await db.pageLayout.findUnique({ where: { type_slug: { type: live.type, slug } } });
  const stored = [...parseStoredBlocks(live.jsonBlocks), ...parseStoredBlocks(draft?.jsonBlocks)];
  const gate = gateRestore(user.permissions, stored, v.blocks);
  if (!gate.ok) return gate;
  // Snapshot what the owner sees now (draft if any, else live) so this is always undoable.
  const current = draft ? parseStoredBlocks(draft.jsonBlocks) : parseStoredBlocks(live.jsonBlocks);
  await recordRevision(live.id, current, { kind: "before-restore", label: snapshotLabel, user });
  await db.pageLayout.upsert({
    where: { type_slug: { type: live.type, slug } },
    create: { type: live.type, slug, templateId: DRAFT_MARKER, jsonBlocks: json(v.blocks), isPublished: false },
    update: { jsonBlocks: json(v.blocks) },
  });
  const changed = flattenBlocks(v.blocks).filter((b) => gate.changedIds.includes(b.id));
  await audit(user.id, action, { type: "PageLayout", id: live.id }, {
    blocks: countBlocks(v.blocks),
    ...extra,
    ...(changed.length ? { codeBlocksChanged: changed.length, codeSha256: Object.fromEntries(changed.map((b) => [b.id, codeDigest(b)])) } : {}),
  });
  revalidatePath("/admin/pages"); // draft only: nothing public changes
  return { ok: true, blocks: v.blocks, pageType: live.type === "HOME" ? "HOME" : "CUSTOM_PAGE" };
}

export async function listRevisions(pageId: string): Promise<RevisionMeta[]> {
  await requirePermission("pages:write");
  return listRevisionMetas(pageId);
}

/** Blocks of a revision, for preview only (never written). */
export async function getRevisionBlocks(pageId: string, revisionId: string): Promise<Block[] | null> {
  await requirePermission("pages:write");
  const rev = await loadRevision(pageId, revisionId);
  if (!rev) return null;
  const v = validateBlocks(rev.blocks);
  return v.ok ? v.blocks : null;
}

export async function restoreRevision(pageId: string, revisionId: string): Promise<RevisionResult<{ blocks: Block[] }>> {
  const user = await requirePermission("pages:write");
  if (!isValidPageId(pageId) || !isValidPageId(revisionId)) return { ok: false, error: "Version not found" };
  const rev = await loadRevision(pageId, revisionId);
  if (!rev) return { ok: false, error: "Version not found" };
  const r = await writeDraft(user, pageId, rev.blocks, "Before restoring an earlier version", "page.restoreRevision", { revisionId, revisionKind: rev.kind });
  return r.ok ? { ok: true, blocks: r.blocks, message: "Earlier version restored as a draft. Publish when you are happy with it." } : r;
}

/** Restore the last published version into the draft. */
export async function restoreOriginal(pageId: string): Promise<RevisionResult<{ blocks: Block[] }>> {
  const user = await requirePermission("pages:write");
  if (!isValidPageId(pageId)) return { ok: false, error: "Page not found" };
  const rev = await loadLatestOfKind(pageId, "publish");
  let blocksRaw: unknown = rev?.blocks;
  if (!rev) {
    const live = await loadPage(pageId);
    if (!live || !live.isPublished) return { ok: false, error: "There is no published version to go back to" };
    blocksRaw = live.jsonBlocks;
  }
  const r = await writeDraft(user, pageId, blocksRaw, "Before going back to the published version", "page.restoreOriginal", { revisionId: rev?.id ?? null });
  return r.ok ? { ok: true, blocks: r.blocks, message: "Went back to the published version (as a draft)." } : r;
}

export async function applyStarter(pageId: string, starterId: string): Promise<RevisionResult<{ blocks: Block[] }>> {
  const user = await requirePermission("pages:write");
  if (typeof starterId !== "string" || starterId.length > 64) return { ok: false, error: "Starter not found" };
  const starter = getStarter(starterId);
  if (!starter) return { ok: false, error: "Starter not found" };
  const r = await writeDraft(user, pageId, starter.build(), `Before applying starter "${starter.name}"`, "page.applyStarter", { starterId: starter.id });
  if (!r.ok) return r;
  const warn = starterKindWarning(r.pageType, starter.kind);
  return { ok: true, blocks: r.blocks, message: warn ?? "Starter applied as a draft. Publish when you are happy with it." };
}
