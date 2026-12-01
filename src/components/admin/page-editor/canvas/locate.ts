import { findBlock, isContainerType, type Block } from "@/components/blocks/tree";
import { spotFor, type DropSpot, type Relation } from "../dnd/geometry";

export type Box = { left: number; top: number; width: number; height: number };
export type Indicator = { box?: Box; line?: Box };
export type Located = { spot: DropSpot; indicator: Indicator };

type Axis = "x" | "y";

const blockEl = (el: Element | null, root: HTMLElement): HTMLElement | null => {
  const b = el?.closest<HTMLElement>("[data-block-id]") ?? null;
  return b && root.contains(b) ? b : null;
};

/** Block element (inside `root`) under a client point, ignoring overlay elements. */
export function blockAt(doc: Document, root: HTMLElement, x: number, y: number): HTMLElement | null {
  for (const el of doc.elementsFromPoint(x, y)) {
    const b = blockEl(el, root);
    if (b) return b;
  }
  return null;
}

const rel = (r: DOMRect, o: DOMRect): Box => ({ left: r.left - o.left, top: r.top - o.top, width: r.width, height: r.height });

function lineFor(r: DOMRect, o: DOMRect, side: "before" | "after", axis: Axis): Box {
  const b = rel(r, o);
  return axis === "y"
    ? { left: b.left, top: (side === "before" ? b.top : b.top + b.height) - 1.5, width: b.width, height: 3 }
    : { left: (side === "before" ? b.left : b.left + b.width) - 1.5, top: b.top, width: 3, height: b.height };
}

/** Do the first two rects sit side by side (a row) rather than stacked? */
function axisOf(rects: DOMRect[]): Axis {
  if (rects.length < 2) return "y";
  const [a, b] = rects;
  const overlap = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
  return overlap > Math.min(a.height, b.height) * 0.5 ? "x" : "y";
}

function childEls(root: HTMLElement, ids: string[]): { id: string; el: HTMLElement }[] {
  const out: { id: string; el: HTMLElement }[] = [];
  for (const id of ids) {
    const el = root.querySelector<HTMLElement>(`[data-block-id="${CSS.escape(id)}"]`);
    if (el) out.push({ id, el });
  }
  return out;
}

/** Nearest slot among sibling elements for a pointer position. */
function nearest(items: { id: string; el: HTMLElement }[], x: number, y: number): { id: string; side: "before" | "after"; rect: DOMRect; axis: Axis } {
  const rects = items.map((i) => i.el.getBoundingClientRect());
  const axis = axisOf(rects);
  let best = 0;
  let bestD = Infinity;
  rects.forEach((r, i) => {
    const dx = x < r.left ? r.left - x : x > r.right ? x - r.right : 0;
    const dy = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  });
  const r = rects[best];
  const before = axis === "y" ? y < r.top + r.height / 2 : x < r.left + r.width / 2;
  return { id: items[best].id, side: before ? "before" : "after", rect: r, axis };
}

/**
 * Where would a drop at (x, y) land? Container interiors accept "inside" drops, their outer edge means before/after the
 * container. `valid` lets the caller veto the "inside" interpretation (depth / child caps) so it falls back to "after".
 */
export function locateDrop(doc: Document, root: HTMLElement, tree: Block[], x: number, y: number, valid: (s: DropSpot) => boolean): Located | null {
  const o = root.getBoundingClientRect();
  const hit = blockAt(doc, root, x, y);

  if (!hit) {
    if (!tree.length) return { spot: { parentId: null, index: 0 }, indicator: { box: { left: 0, top: 0, width: o.width, height: Math.min(o.height, 240) } } };
    const items = childEls(root, tree.map((b) => b.id));
    if (!items.length) return { spot: { parentId: null, index: tree.length }, indicator: {} };
    const n = nearest(items, x, y);
    const spot = spotFor(tree, n.id, n.side);
    return spot ? { spot, indicator: { line: lineFor(n.rect, o, n.side, "y") } } : null;
  }

  const id = hit.dataset.blockId as string;
  const block = findBlock(tree, id);
  if (!block) return null;
  const r = hit.getBoundingClientRect();

  if (isContainerType(block.type)) {
    const edge = Math.max(6, Math.min(18, r.height * 0.2));
    const nearEdge = y < r.top + edge ? "before" : y > r.bottom - edge ? "after" : null;
    if (!nearEdge) {
      const inside = spotFor(tree, id, "inside");
      if (inside && valid(inside)) {
        const kids = childEls(root, (block.children ?? []).map((c) => c.id));
        if (!kids.length) return { spot: inside, indicator: { box: rel(r, o) } };
        const n = nearest(kids, x, y);
        const s = spotFor(tree, n.id, n.side);
        if (s) return { spot: s, indicator: { box: rel(r, o), line: lineFor(n.rect, o, n.side, n.axis) } };
      }
    }
    const side: Relation = nearEdge ?? (y < r.top + r.height / 2 ? "before" : "after");
    const spot = spotFor(tree, id, side);
    return spot ? { spot, indicator: { line: lineFor(r, o, side as "before" | "after", "y") } } : null;
  }

  // Leaf: before/after among its siblings along their axis.
  const parentEl = hit.parentElement?.closest<HTMLElement>("[data-block-id]") ?? null;
  const parentBlock = parentEl && root.contains(parentEl) ? findBlock(tree, parentEl.dataset.blockId as string) : null;
  const sibs = childEls(root, (parentBlock?.children ?? tree).map((c) => c.id));
  const axis = axisOf(sibs.map((s) => s.el.getBoundingClientRect()));
  const before = axis === "y" ? y < r.top + r.height / 2 : x < r.left + r.width / 2;
  const side = before ? "before" : "after";
  const spot = spotFor(tree, id, side);
  return spot ? { spot, indicator: { line: lineFor(r, o, side, axis) } } : null;
}
