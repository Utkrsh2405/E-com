/**
 * Pure helpers for the nested block tree. No React, no DB, no registry import (client + server safe).
 * Every mutating helper is immutable (returns a new tree) and enforces the structural caps.
 */

export type Block = { id: string; type: string; props: Record<string, unknown>; children?: Block[] };

/** Block types that may hold children. */
export const CONTAINER_TYPES: readonly string[] = ["Section"];
/** Depth counts the top level as 1. A container at MAX_DEPTH cannot hold children. */
export const MAX_DEPTH = 3;
export const MAX_CHILDREN = 12;
export const MAX_TOTAL_BLOCKS = 150;

export const isContainerType = (type: string): boolean => CONTAINER_TYPES.includes(type);

/** Whether a block of `parentType` may hold a block of `childType` (type rule only; depth/caps are checked by the mutators). */
export function canContain(parentType: string, childType: string): boolean {
  return isContainerType(parentType) && typeof childType === "string" && childType.length > 0;
}

export type TreeResult = { ok: true; tree: Block[] } | { ok: false; error: string };

let counter = 0;
/** Fresh block id: matches BLOCK_ID_RE (/^b_[A-Za-z0-9_-]{1,62}$/). */
export function newId(): string {
  counter = (counter + 1) % 1_679_616;
  return `b_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36)}${counter.toString(36)}`;
}

/* ---------- queries ---------- */

/** Depth-first (pre-order) list of every block in the tree. */
export function flatten(tree: readonly Block[]): Block[] {
  const out: Block[] = [];
  const walk = (list: readonly Block[]) => {
    for (const b of list) {
      out.push(b);
      if (b.children?.length) walk(b.children);
    }
  };
  walk(tree);
  return out;
}

export type FlatEntry = { block: Block; parentId: string | null; depth: number; index: number };

/** Like flatten, with parent id, depth (top level = 1) and index within the parent. */
export function flattenWithMeta(tree: readonly Block[]): FlatEntry[] {
  const out: FlatEntry[] = [];
  const walk = (list: readonly Block[], parentId: string | null, depth: number) => {
    list.forEach((block, index) => {
      out.push({ block, parentId, depth, index });
      if (block.children?.length) walk(block.children, block.id, depth + 1);
    });
  };
  walk(tree, null, 1);
  return out;
}

export const countBlocks = (tree: readonly Block[]): number => flatten(tree).length;

export function findBlock(tree: readonly Block[], id: string): Block | null {
  for (const b of tree) {
    if (b.id === id) return b;
    if (b.children?.length) {
      const f = findBlock(b.children, id);
      if (f) return f;
    }
  }
  return null;
}

/** Parent block of `id`; `null` when `id` is top-level or not found (use findLocation to tell them apart). */
export function findParent(tree: readonly Block[], id: string): Block | null {
  const loc = findLocation(tree, id);
  return loc && loc.parentId ? findBlock(tree, loc.parentId) : null;
}

export function findLocation(tree: readonly Block[], id: string): { parentId: string | null; index: number; depth: number } | null {
  const e = flattenWithMeta(tree).find((x) => x.block.id === id);
  return e ? { parentId: e.parentId, index: e.index, depth: e.depth } : null;
}

/** Depth of `id` (top level = 1), or 0 when not found. */
export const depthOf = (tree: readonly Block[], id: string): number => findLocation(tree, id)?.depth ?? 0;

/** Number of levels in the subtree rooted at `b` (a leaf is 1). */
export function subtreeHeight(b: Block): number {
  let h = 0;
  for (const c of b.children ?? []) h = Math.max(h, subtreeHeight(c));
  return h + 1;
}

export function isDescendant(tree: readonly Block[], ancestorId: string, id: string): boolean {
  const a = findBlock(tree, ancestorId);
  return !!a && a.id !== id && flatten(a.children ?? []).some((c) => c.id === id);
}

/* ---------- transforms ---------- */

/** Replace the block with `id` by fn(block). Returns the same tree reference when nothing matched. */
export function mapBlock(tree: readonly Block[], id: string, fn: (b: Block) => Block): Block[] {
  let changed = false;
  const walk = (list: readonly Block[]): Block[] =>
    list.map((b) => {
      if (b.id === id) {
        changed = true;
        return fn(b);
      }
      if (b.children?.length) {
        const kids = walk(b.children);
        if (kids.some((k, i) => k !== b.children![i])) return { ...b, children: kids };
      }
      return b;
    });
  const out = walk(tree);
  return changed ? out : (tree as Block[]);
}

/** Remove a block (and its subtree). Unknown ids are a no-op. */
export function removeBlock(tree: readonly Block[], id: string): Block[] {
  const walk = (list: readonly Block[]): Block[] =>
    list
      .filter((b) => b.id !== id)
      .map((b) => (b.children?.length ? { ...b, children: walk(b.children) } : b));
  return walk(tree);
}

function checkInsert(tree: readonly Block[], parentId: string | null, block: Block, extraRemoved = 0): string | null {
  const h = subtreeHeight(block);
  if (parentId === null) {
    if (h > MAX_DEPTH) return `Blocks can be nested at most ${MAX_DEPTH} levels deep`;
  } else {
    const parent = findBlock(tree, parentId);
    if (!parent) return "Parent block not found";
    if (!canContain(parent.type, block.type)) return `${parent.type} cannot contain ${block.type}`;
    if ((parent.children?.length ?? 0) >= MAX_CHILDREN) return `A container holds at most ${MAX_CHILDREN} blocks`;
    if (depthOf(tree, parentId) + h > MAX_DEPTH) return `Blocks can be nested at most ${MAX_DEPTH} levels deep`;
  }
  if (countBlocks(tree) - extraRemoved + countBlocks([block]) > MAX_TOTAL_BLOCKS) return `At most ${MAX_TOTAL_BLOCKS} blocks per page`;
  return null;
}

function insertRaw(tree: readonly Block[], parentId: string | null, index: number, block: Block): Block[] {
  const put = (list: readonly Block[]) => {
    const i = Math.max(0, Math.min(Number.isFinite(index) ? Math.trunc(index) : list.length, list.length));
    return [...list.slice(0, i), block, ...list.slice(i)];
  };
  if (parentId === null) return put(tree);
  return mapBlock(tree, parentId, (p) => ({ ...p, children: put(p.children ?? []) }));
}

/** Insert `block` into `parentId` (null = top level) at `index` (clamped). Rejects duplicate ids and cap/type violations. */
export function insertBlock(tree: readonly Block[], parentId: string | null, index: number, block: Block): TreeResult {
  const ids = new Set(flatten(tree).map((b) => b.id));
  if (flatten([block]).some((b) => ids.has(b.id))) return { ok: false, error: "Duplicate block id" };
  const err = checkInsert(tree, parentId, block);
  if (err) return { ok: false, error: err };
  return { ok: true, tree: insertRaw(tree, parentId, index, block) };
}

/** Move a block (with its subtree) to `newParentId` (null = top level) at `index`. `index` refers to the target list AFTER the block is lifted out. */
export function moveBlock(tree: readonly Block[], id: string, newParentId: string | null, index: number): TreeResult {
  const block = findBlock(tree, id);
  if (!block) return { ok: false, error: "Block not found" };
  if (newParentId === id || (newParentId !== null && isDescendant(tree, id, newParentId))) {
    return { ok: false, error: "Cannot move a block into itself" };
  }
  const without = removeBlock(tree, id);
  const err = checkInsert(without, newParentId, block);
  if (err) return { ok: false, error: err };
  return { ok: true, tree: insertRaw(without, newParentId, index, block) };
}

/** Deep copy with fresh ids for every node. */
export function cloneWithNewIds(b: Block): Block {
  const copy: Block = { id: newId(), type: b.type, props: structuredClone(b.props) };
  if (b.children) copy.children = b.children.map(cloneWithNewIds);
  return copy;
}

/** Duplicate a block right after the original (same parent). Returns the new tree and the new block id. */
export function duplicateBlock(tree: readonly Block[], id: string): (TreeResult & { newId?: string }) {
  const loc = findLocation(tree, id);
  const orig = findBlock(tree, id);
  if (!loc || !orig) return { ok: false, error: "Block not found" };
  const copy = cloneWithNewIds(orig);
  const err = checkInsert(tree, loc.parentId, copy);
  if (err) return { ok: false, error: err };
  return { ok: true, tree: insertRaw(tree, loc.parentId, loc.index + 1, copy), newId: copy.id };
}
