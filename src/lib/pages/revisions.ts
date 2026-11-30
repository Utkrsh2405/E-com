import { CODE_PERMISSION, diffCustomCode } from "./custom-code";

/** Page version history. Pure helpers at the top (no DB); storage helpers lazily import the DB. */

export type RevisionKind = "publish" | "save" | "before-restore" | "starter";
export type RevisionMeta = { id: string; at: string; byName: string | null; kind: RevisionKind; label: string; blockCount: number };
type AnyBlock = { id: string; type: string; props: Record<string, unknown>; children?: readonly AnyBlock[] };
export type StoredRevision = { id: string; at: string; byUserId: string | null; byName: string | null; kind: RevisionKind; label: string; blockCount: number; blocks: unknown[] };

export const MAX_REVISIONS = 20;
export const MAX_REVISION_BYTES = 400 * 1024;
export const SAVE_DEBOUNCE_MS = 5 * 60 * 1000;
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const KINDS: readonly string[] = ["publish", "save", "before-restore", "starter"];

export const revisionKey = (pageId: string) => `page-rev:${pageId}`;
export const isValidPageId = (id: unknown): id is string => typeof id === "string" && ID_RE.test(id);

const countAll = (tree: readonly AnyBlock[]): number => tree.reduce((n, b) => n + 1 + (b.children ? countAll(b.children) : 0), 0);

/** Lenient parse of the stored blob; drops malformed entries. Result is sorted newest first. */
export function parseRevisions(raw: unknown): StoredRevision[] {
  const list = (raw as { revisions?: unknown } | null)?.revisions;
  if (!Array.isArray(list)) return [];
  const out: StoredRevision[] = [];
  for (const r of list as Record<string, unknown>[]) {
    if (!r || typeof r.id !== "string" || typeof r.at !== "string" || !Array.isArray(r.blocks) || !KINDS.includes(r.kind as string)) continue;
    out.push({
      id: r.id,
      at: r.at,
      byUserId: typeof r.byUserId === "string" ? r.byUserId : null,
      byName: typeof r.byName === "string" ? r.byName : null,
      kind: r.kind as RevisionKind,
      label: typeof r.label === "string" ? r.label.slice(0, 120) : "",
      blockCount: countAll(r.blocks as AnyBlock[]),
      blocks: r.blocks,
    });
  }
  return out.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
}

export const toMeta = ({ id, at, byName, kind, label, blockCount }: StoredRevision): RevisionMeta => ({ id, at, byName, kind, label, blockCount });

/** Adds `rev` (newest first), skips it if over the byte cap, then caps the list by dropping the oldest. */
export function addRevision(list: readonly StoredRevision[], rev: StoredRevision): StoredRevision[] {
  if (JSON.stringify(rev.blocks).length > MAX_REVISION_BYTES) return [...list];
  return [rev, ...list.filter((r) => r.id !== rev.id)].slice(0, MAX_REVISIONS);
}

/** True when a debounced 'save' revision is due (none within SAVE_DEBOUNCE_MS). */
export function shouldSnapshotSave(list: readonly StoredRevision[], now: number): boolean {
  const last = list.find((r) => r.kind === "save");
  if (!last) return true;
  const t = Date.parse(last.at);
  return Number.isNaN(t) || now - t >= SAVE_DEBOUNCE_MS;
}

/** Pure restore gate: code in `target` that is not already in `stored` needs pages:code. */
export function gateRestore(
  permissions: readonly string[],
  stored: readonly AnyBlock[],
  target: readonly AnyBlock[],
): { ok: true; changedIds: string[] } | { ok: false; error: string } {
  const { changedIds } = diffCustomCode(stored, target);
  if (changedIds.length && !permissions.includes(CODE_PERMISSION)) {
    return { ok: false, error: `This version contains custom code that is not on the page now; restoring it requires the ${CODE_PERMISSION} permission` };
  }
  return { ok: true, changedIds };
}

export type StarterKind = "home" | "page";
/** Mismatch is allowed; returns a warning message or null. */
export function starterKindWarning(pageType: "HOME" | "CUSTOM_PAGE", starterKind: StarterKind): string | null {
  const want: StarterKind = pageType === "HOME" ? "home" : "page";
  return want === starterKind ? null : `This starter was designed for ${starterKind === "home" ? "the home page" : "other pages"}, so it may look unusual here.`;
}

// ---- storage (DB) ----

const MAX_ATTEMPTS = 5;

/** Optimistic read-modify-write on the StoreSetting row (updatedAt as version token). `mutate` must be re-runnable. */
async function mutateRevisions<R>(pageId: string, mutate: (list: StoredRevision[]) => { list: StoredRevision[] | null; result: R }): Promise<R> {
  const { db } = await import("@/lib/db");
  const key = revisionKey(pageId);
  for (let i = 0; i < MAX_ATTEMPTS; i++) {
    const row = await db.storeSetting.findUnique({ where: { key } });
    const m = mutate(parseRevisions(row?.value));
    if (!m.list) return m.result;
    const value = { revisions: m.list } as object;
    if (!row) {
      try {
        await db.storeSetting.create({ data: { key, value } });
        return m.result;
      } catch (e) {
        if ((e as { code?: string }).code === "P2002") continue;
        throw e;
      }
    }
    const res = await db.storeSetting.updateMany({ where: { key, updatedAt: row.updatedAt }, data: { value } });
    if (res.count === 1) return m.result;
  }
  throw new Error("Could not record revision due to concurrent changes");
}

/** Metadata only (no blocks). Callers must have checked permission. */
export async function listRevisionMetas(pageId: string): Promise<RevisionMeta[]> {
  if (!isValidPageId(pageId)) return [];
  const { db } = await import("@/lib/db");
  const row = await db.storeSetting.findUnique({ where: { key: revisionKey(pageId) } });
  return parseRevisions(row?.value).map(toMeta);
}

export async function loadRevision(pageId: string, revisionId: string): Promise<StoredRevision | null> {
  if (!isValidPageId(pageId) || !isValidPageId(revisionId)) return null;
  const { db } = await import("@/lib/db");
  const row = await db.storeSetting.findUnique({ where: { key: revisionKey(pageId) } });
  return parseRevisions(row?.value).find((r) => r.id === revisionId) ?? null;
}

export async function loadLatestOfKind(pageId: string, kind: RevisionKind): Promise<StoredRevision | null> {
  if (!isValidPageId(pageId)) return null;
  const { db } = await import("@/lib/db");
  const row = await db.storeSetting.findUnique({ where: { key: revisionKey(pageId) } });
  return parseRevisions(row?.value).find((r) => r.kind === kind) ?? null;
}

/** Best-effort snapshot: never throws. kind 'save' is debounced. */
export async function recordRevision(
  pageId: string,
  blocks: unknown[],
  opts: { kind: RevisionKind; label?: string; user?: { id?: string | null; name?: string | null } | null },
): Promise<void> {
  try {
    if (!isValidPageId(pageId) || !Array.isArray(blocks)) return;
    const { randomUUID } = await import("node:crypto");
    const now = Date.now();
    const rev: StoredRevision = {
      id: randomUUID().replace(/-/g, "").slice(0, 16),
      at: new Date(now).toISOString(),
      byUserId: opts.user?.id ?? null,
      byName: opts.user?.name ? String(opts.user.name).slice(0, 80) : null,
      kind: opts.kind,
      label: opts.label ?? "",
      blockCount: countAll(blocks as AnyBlock[]),
      blocks,
    };
    await mutateRevisions(pageId, (list) => {
      if (opts.kind === "save" && !shouldSnapshotSave(list, now)) return { list: null, result: undefined };
      return { list: addRevision(list, rev), result: undefined };
    });
  } catch {
    /* best effort */
  }
}
