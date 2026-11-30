"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { audit, requirePermission } from "@/lib/guard";
import type { ProductCardData } from "@/lib/shop/data";
import type { Block } from "@/components/blocks/registry";
import { countBlocks } from "@/components/blocks/tree";
import { CODE_PERMISSION, codeDigest, customCodeBlocks, diffCustomCode, flattenBlocks } from "./custom-code";
import { resolveBlockData } from "./data";
import { recordRevision } from "./revisions";
import { DRAFT_MARKER, createPageSchema, draftSlugFor, idSchema, parseStoredBlocks, validateBlocks } from "./schema";

export type ActionResult<T = object> = ({ ok: true } & T) | { ok: false; error: string };

const json = (v: unknown) => v as Prisma.InputJsonValue;
const isUniqueViolation = (e: unknown) => typeof e === "object" && e !== null && (e as { code?: string }).code === "P2002";

function bust(type: string, slug: string | null) {
  revalidateTag("pages", "max");
  revalidateTag(`page:${type === "HOME" ? "home" : slug}`, "max");
  revalidatePath(type === "HOME" ? "/" : `/pages/${slug}`);
  revalidatePath("/admin/pages");
}

async function loadLive(idRaw: string) {
  const id = idSchema.safeParse(idRaw);
  if (!id.success) return null;
  const live = await db.pageLayout.findUnique({ where: { id: id.data } });
  if (!live || live.templateId === DRAFT_MARKER || (live.type !== "HOME" && live.type !== "CUSTOM_PAGE")) return null;
  // "__"-prefixed slugs are system rows (webhooks/plugins/seo/design config blobs), never editable as pages.
  if (live.slug?.startsWith("__")) return null;
  return live;
}

// Constant key for the advisory lock that serialises HOME-layout creation (slug NULL defeats the (type, slug) unique index).
const HOME_LOCK_KEY = 726_001_001;

/** Ensure the single HOME layout exists (unpublished, empty). Race-safe via a transaction-scoped advisory lock. */
export async function ensureHomePage(): Promise<ActionResult<{ id: string }>> {
  const user = await requirePermission("pages:write");
  const where = { type: "HOME" as const, slug: null, templateId: { not: DRAFT_MARKER } };
  const orderBy = [{ updatedAt: "desc" as const }, { id: "asc" as const }];
  const existing = await db.pageLayout.findFirst({ where, orderBy });
  if (existing) return { ok: true, id: existing.id };
  const { id, created } = await db.$transaction(async (tx) => {
    await tx.$executeRaw(Prisma.sql`SELECT pg_advisory_xact_lock(${HOME_LOCK_KEY})`);
    const again = await tx.pageLayout.findFirst({ where, orderBy });
    if (again) return { id: again.id, created: false };
    const row = await tx.pageLayout.create({ data: { type: "HOME", slug: null, templateId: "default", jsonBlocks: [], isPublished: false } });
    return { id: row.id, created: true };
  });
  if (created) {
    await audit(user.id, "page.create", { type: "PageLayout", id }, { type: "HOME" });
    revalidatePath("/admin/pages");
  }
  return { ok: true, id };
}

export async function createCustomPage(input: { slug: string }): Promise<ActionResult<{ id: string }>> {
  const user = await requirePermission("pages:write");
  const p = createPageSchema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message ?? "Invalid slug" };
  try {
    const row = await db.pageLayout.create({
      data: { type: "CUSTOM_PAGE", slug: p.data.slug, templateId: "default", jsonBlocks: [], isPublished: false },
    });
    await audit(user.id, "page.create", { type: "PageLayout", id: row.id }, { type: "CUSTOM_PAGE", slug: p.data.slug });
    revalidatePath("/admin/pages");
    return { ok: true, id: row.id };
  } catch (e) {
    if (isUniqueViolation(e)) return { ok: false, error: "Slug already in use" };
    throw e;
  }
}

type PageRow = NonNullable<Awaited<ReturnType<typeof loadLive>>>;

/**
 * Permission gate for raw code. Every CustomCode block in `blocks` that is new to this page (id not in the stored
 * live or draft blocks) or whose html/css/js differ from the stored block with the same id needs `pages:code`.
 * Decided server-side from the stored rows and the session; nothing the client sends can waive it.
 * Returns an error shaped like the other block errors ("Custom code #N: code - ...") plus audit metadata.
 */
async function checkCustomCode(
  user: { permissions: readonly string[] },
  live: PageRow,
  blocks: Block[],
): Promise<{ ok: false; error: string } | { ok: true; audit: Record<string, unknown> }> {
  if (!customCodeBlocks(blocks).length) return { ok: true, audit: {} };
  const draft = await db.pageLayout.findUnique({ where: { type_slug: { type: live.type, slug: draftSlugFor(live.id) } } });
  const stored = [...parseStoredBlocks(live.jsonBlocks), ...parseStoredBlocks(draft?.jsonBlocks)];
  const { changedIds } = diffCustomCode(stored, blocks);
  if (!changedIds.length) return { ok: true, audit: {} };
  const changedSet = new Set(changedIds);
  if (!user.permissions.includes(CODE_PERMISSION)) {
    const msgs = flattenBlocks(blocks)
      .map((b, i) => (changedSet.has(b.id) ? `Custom code #${i + 1}: code - adding or changing code requires the ${CODE_PERMISSION} permission` : null))
      .filter((m): m is string => m !== null);
    return { ok: false, error: msgs.slice(0, 3).join("; ") };
  }
  const changed = flattenBlocks(blocks).filter((b) => changedSet.has(b.id));
  return {
    ok: true,
    audit: { codeBlocksChanged: changed.length, codeSha256: Object.fromEntries(changed.map((b) => [b.id, codeDigest(b)])) },
  };
}

/** Saves blocks as a draft copy; the live (published) layout is untouched. */
export async function saveDraft(idRaw: string, blocksRaw: unknown): Promise<ActionResult> {
  const user = await requirePermission("pages:write");
  const live = await loadLive(idRaw);
  if (!live) return { ok: false, error: "Page not found" };
  const v = validateBlocks(blocksRaw);
  if (!v.ok) return v;
  const gate = await checkCustomCode(user, live, v.blocks);
  if (!gate.ok) return gate;
  const slug = draftSlugFor(live.id);
  await db.pageLayout.upsert({
    where: { type_slug: { type: live.type, slug } },
    create: { type: live.type, slug, templateId: DRAFT_MARKER, jsonBlocks: json(v.blocks), isPublished: false },
    update: { jsonBlocks: json(v.blocks) },
  });
  try {
    await recordRevision(live.id, v.blocks, { kind: "save", label: "Saved changes", user });
  } catch {
    /* history is best-effort */
  }
  await audit(user.id, "page.saveDraft", { type: "PageLayout", id: live.id }, { blocks: countBlocks(v.blocks), ...gate.audit });
  revalidatePath("/admin/pages");
  return { ok: true };
}

/** Validates + publishes the given blocks as the live layout, then discards the draft copy. */
export async function publishPage(idRaw: string, blocksRaw: unknown): Promise<ActionResult> {
  const user = await requirePermission("pages:write");
  const live = await loadLive(idRaw);
  if (!live) return { ok: false, error: "Page not found" };
  const v = validateBlocks(blocksRaw);
  if (!v.ok) return v;
  const gate = await checkCustomCode(user, live, v.blocks);
  if (!gate.ok) return gate;
  await db.$transaction([
    db.pageLayout.update({ where: { id: live.id }, data: { jsonBlocks: json(v.blocks), isPublished: true } }),
    db.pageLayout.deleteMany({ where: { type: live.type, slug: draftSlugFor(live.id), templateId: DRAFT_MARKER } }),
  ]);
  await audit(user.id, "page.publish", { type: "PageLayout", id: live.id }, { type: live.type, slug: live.slug, blocks: countBlocks(v.blocks), ...gate.audit });
  try {
    await recordRevision(live.id, v.blocks, { kind: "publish", label: "Published", user });
  } catch {
    /* history is best-effort */
  }
  bust(live.type, live.slug);
  return { ok: true };
}

export async function unpublishPage(idRaw: string): Promise<ActionResult> {
  const user = await requirePermission("pages:write");
  const live = await loadLive(idRaw);
  if (!live) return { ok: false, error: "Page not found" };
  await db.pageLayout.update({ where: { id: live.id }, data: { isPublished: false } });
  await audit(user.id, "page.unpublish", { type: "PageLayout", id: live.id }, { type: live.type, slug: live.slug });
  bust(live.type, live.slug);
  return { ok: true };
}

export async function discardDraft(idRaw: string): Promise<ActionResult> {
  const user = await requirePermission("pages:write");
  const live = await loadLive(idRaw);
  if (!live) return { ok: false, error: "Page not found" };
  await db.pageLayout.deleteMany({ where: { type: live.type, slug: draftSlugFor(live.id), templateId: DRAFT_MARKER } });
  await audit(user.id, "page.discardDraft", { type: "PageLayout", id: live.id });
  revalidatePath("/admin/pages");
  return { ok: true };
}

export async function deleteCustomPage(idRaw: string): Promise<ActionResult> {
  const user = await requirePermission("pages:write");
  const live = await loadLive(idRaw);
  if (!live) return { ok: false, error: "Page not found" };
  if (live.type !== "CUSTOM_PAGE") return { ok: false, error: "The home page cannot be deleted" };
  await db.$transaction([
    db.pageLayout.deleteMany({ where: { type: live.type, slug: draftSlugFor(live.id) } }),
    db.pageLayout.delete({ where: { id: live.id } }),
  ]);
  await audit(user.id, "page.delete", { type: "PageLayout", id: live.id }, { slug: live.slug });
  bust(live.type, live.slug);
  return { ok: true };
}

/** Product data for the editor's live preview (same resolver as the public site). */
export async function getPreviewData(blocksRaw: unknown): Promise<ActionResult<{ products: Record<string, ProductCardData[]> }>> {
  await requirePermission("pages:write");
  // Lenient: invalid blocks are skipped by the renderer anyway.
  const ctx = await resolveBlockData(parseStoredBlocks(blocksRaw));
  return { ok: true, products: ctx.products as Record<string, ProductCardData[]> };
}
