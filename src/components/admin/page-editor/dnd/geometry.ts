import { insertBlock, moveBlock, findBlock, findLocation, type Block } from "@/components/blocks/tree";

/** A place in the tree: a parent (null = top level) and an index in that parent's child list. */
export type DropSpot = { parentId: string | null; index: number };
export type Relation = "before" | "inside" | "after";

export type DropItems = { kind: "move"; ids: string[] } | { kind: "insert"; blocks: Block[] };
export type DropResult = { ok: true; tree: Block[]; ids: string[] } | { ok: false; error: string };

/** Spot for "before/after/inside `refId`". Null when the block does not exist. */
export function spotFor(tree: readonly Block[], refId: string, rel: Relation): DropSpot | null {
  const b = findBlock(tree, refId);
  if (!b) return null;
  if (rel === "inside") return { parentId: b.id, index: b.children?.length ?? 0 };
  const loc = findLocation(tree, refId);
  if (!loc) return null;
  return { parentId: loc.parentId, index: loc.index + (rel === "after" ? 1 : 0) };
}

/** Which of before / inside / after a vertical pointer position falls into on a layer row. */
export function classifyRow(y: number, top: number, height: number, canNest: boolean): Relation {
  const f = height > 0 ? (y - top) / height : 0.5;
  if (!canNest) return f < 0.5 ? "before" : "after";
  return f < 0.28 ? "before" : f > 0.72 ? "after" : "inside";
}

/**
 * Pure drop application (also used as a dry-run for validity). Moves keep the document order of `ids`; indexes in
 * `spot` always refer to the target list BEFORE anything is lifted out, so callers never adjust them.
 */
export function applyDrop(tree: readonly Block[], spot: DropSpot, items: DropItems): DropResult {
  if (items.kind === "insert") {
    let cur = tree as Block[];
    let at = spot.index;
    for (const b of items.blocks) {
      const r = insertBlock(cur, spot.parentId, at, b);
      if (!r.ok) return r;
      cur = r.tree;
      at++;
    }
    return { ok: true, tree: cur, ids: items.blocks.map((b) => b.id) };
  }
  const wanted = new Set(items.ids);
  const order: string[] = [];
  const walk = (list: readonly Block[], insideDragged: boolean) => {
    for (const b of list) {
      const dragged = wanted.has(b.id);
      if (dragged && !insideDragged) order.push(b.id);
      if (b.children?.length) walk(b.children, insideDragged || dragged);
    }
  };
  walk(tree, false);
  if (!order.length) return { ok: false, error: "Nothing to move" };

  const targetList = spot.parentId === null ? (tree as Block[]) : (findBlock(tree, spot.parentId)?.children ?? []);
  // Dragged blocks that sit before the insertion index in the same list leave a gap that shifts the index.
  const shift = order.filter((id) => {
    const i = targetList.findIndex((b) => b.id === id);
    return i >= 0 && i < spot.index;
  }).length;
  let cur = tree as Block[];
  let at = spot.index - shift;
  for (const id of order) {
    const r = moveBlock(cur, id, spot.parentId, at);
    if (!r.ok) return r;
    cur = r.tree;
    at++;
  }
  return { ok: true, tree: cur, ids: order };
}
