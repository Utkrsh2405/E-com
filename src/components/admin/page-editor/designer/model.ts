/**
 * Pure helpers for the section designer. The design is always a one-element tree: a root Section whose children are
 * the elements the user dragged in. Every structural change goes through blocks/tree.ts, so canContain, MAX_DEPTH,
 * MAX_CHILDREN and the block cap are enforced in one place.
 */
import {
  cloneWithNewIds,
  duplicateBlock,
  findBlock,
  findLocation,
  insertBlock,
  isContainerType,
  mapBlock,
  moveBlock,
  newId,
  removeBlock,
  type Block,
  type TreeResult,
} from "@/components/blocks/tree";

export type DropPosition = "before" | "after" | "inside";
export type Spot = { parentId: string; index: number };

/** Elements the palette offers. All are existing registry block types. */
export type PaletteItem = { key: string; type: string; label: string; hint: string; icon: string; presets?: Record<string, unknown>; codeOnly?: boolean };

export const PALETTE: readonly PaletteItem[] = [
  { key: "heading", type: "Heading", label: "Heading", hint: "Large title text", icon: "heading" },
  { key: "text", type: "Text", label: "Paragraph", hint: "Body text", icon: "text-block" },
  { key: "image", type: "Image", label: "Image", hint: "A picture", icon: "image" },
  { key: "button", type: "Button", label: "Button", hint: "Link button", icon: "button" },
  { key: "divider", type: "Divider", label: "Divider", hint: "A thin line", icon: "divider" },
  { key: "spacer", type: "Spacer", label: "Spacer", hint: "Empty space", icon: "spacer" },
  { key: "icontext", type: "FeatureGrid", label: "Icon + text", hint: "Icon, title and short text", icon: "features" },
  { key: "video", type: "Video", label: "Video", hint: "Video file or link", icon: "video" },
  { key: "products", type: "ProductGrid", label: "Product grid", hint: "Products from your shop", icon: "grid" },
  { key: "columns", type: "Section", label: "Columns", hint: "Put elements side by side", icon: "section", presets: { layout: "columns", columns: 2, label: "Columns" } },
  { key: "container", type: "Section", label: "Container", hint: "Group elements in a stack", icon: "section", presets: { layout: "stack", label: "Container" } },
  { key: "html", type: "CustomCode", label: "Custom HTML", hint: "Your own HTML, CSS and JS", icon: "code", codeOnly: true },
];

/** A fresh, empty designer root (a vertical stack). */
export function makeRoot(build: (type: string) => Block | null, name = "My section"): Block {
  const root = build("Section") ?? { id: newId(), type: "Section", props: {}, children: [] };
  return { ...root, props: { ...root.props, label: name, layout: "stack", gap: 16 }, children: [] };
}

export const rootOf = (tree: readonly Block[]): Block | null => tree[0] ?? null;
export const rootId = (tree: readonly Block[]): string => tree[0]?.id ?? "";
const countKids = (b: Block): number => (b.children ?? []).reduce((n, c) => n + 1 + countKids(c), 0);
export const elementCount = (tree: readonly Block[]): number => (tree[0] ? countKids(tree[0]) : 0);

/** Where a drop on `targetId` lands. Containers accept "inside"; a leaf asked for "inside" falls back to "after". */
export function resolveDrop(tree: readonly Block[], targetId: string, position: DropPosition): Spot | null {
  const target = findBlock(tree, targetId);
  const loc = findLocation(tree, targetId);
  if (!target || !loc) return null;
  if (position === "inside" || targetId === rootId(tree)) {
    if (!isContainerType(target.type)) return resolveDrop(tree, targetId, "after");
    return { parentId: target.id, index: target.children?.length ?? 0 };
  }
  if (!loc.parentId) return null;
  return { parentId: loc.parentId, index: loc.index + (position === "after" ? 1 : 0) };
}

/**
 * Hit-test an element's hover ratio (0 = top/left edge, 1 = bottom/right edge) into a drop position, using
 * thirds instead of halves. Containers get a visually distinct middle "inside" zone; leaves only split before/after.
 */
export function classifyZone(ratio: number, isContainer: boolean): DropPosition {
  const r = Math.max(0, Math.min(1, ratio));
  if (isContainer) {
    if (r < 1 / 3) return "before";
    if (r > 2 / 3) return "after";
    return "inside";
  }
  return r < 0.5 ? "before" : "after";
}

/** Drop precisely into cell `cellIndex` of a columns/grid container (clamped to its current child count). */
export function resolveCellDrop(tree: readonly Block[], containerId: string, cellIndex: number): Spot | null {
  const c = findBlock(tree, containerId);
  if (!c || !isContainerType(c.type)) return null;
  const len = c.children?.length ?? 0;
  return { parentId: c.id, index: Math.max(0, Math.min(cellIndex, len)) };
}

/** Raise or lower a container's column count, clamped to a sane range. */
export function adjustColumns(tree: readonly Block[], id: string, delta: number): Block[] {
  return mapBlock(tree, id, (b) => {
    const cur = typeof b.props.columns === "number" ? b.props.columns : 2;
    return { ...b, props: { ...b.props, columns: Math.max(1, Math.min(6, cur + delta)) } };
  });
}

/** Set a container's gap directly (used by the live slider/stepper). */
export function setGap(tree: readonly Block[], id: string, gap: number): Block[] {
  return mapBlock(tree, id, (b) => ({ ...b, props: { ...b.props, gap: Math.max(0, Math.min(96, gap)) } }));
}

/** Insert a new element (default: at the end of the root section). */
export function addElement(tree: readonly Block[], block: Block, spot: Spot | null): TreeResult {
  const root = rootOf(tree);
  if (!root) return { ok: false, error: "No section" };
  const s = spot ?? { parentId: root.id, index: root.children?.length ?? 0 };
  return insertBlock(tree, s.parentId, s.index, block);
}

/** Move an element to a spot computed BEFORE it is lifted out (the index is adjusted for same-list moves). */
export function moveElement(tree: readonly Block[], id: string, spot: Spot): TreeResult {
  if (id === rootId(tree)) return { ok: false, error: "The section itself cannot be moved" };
  const loc = findLocation(tree, id);
  if (!loc) return { ok: false, error: "Element not found" };
  const index = loc.parentId === spot.parentId && spot.index > loc.index ? spot.index - 1 : spot.index;
  return moveBlock(tree, id, spot.parentId, index);
}

/** Keyboard alternative: swap with the previous / next sibling. */
export function nudge(tree: readonly Block[], id: string, dir: -1 | 1): TreeResult {
  const loc = findLocation(tree, id);
  if (!loc || !loc.parentId) return { ok: false, error: "Element not found" };
  const len = findBlock(tree, loc.parentId)?.children?.length ?? 0;
  const to = loc.index + dir;
  if (to < 0 || to >= len) return { ok: false, error: dir < 0 ? "Already first" : "Already last" };
  return moveBlock(tree, id, loc.parentId, to);
}

/** Keyboard alternative: pull an element out of its container, right after that container. */
export function outdentElement(tree: readonly Block[], id: string): TreeResult {
  const loc = findLocation(tree, id);
  if (!loc || !loc.parentId) return { ok: false, error: "Element not found" };
  const ploc = findLocation(tree, loc.parentId);
  if (!ploc || !ploc.parentId) return { ok: false, error: "Already at the top of the section" };
  return moveBlock(tree, id, ploc.parentId, ploc.index + 1);
}

/** Keyboard alternative: put an element inside the container next to it. */
export function indentElement(tree: readonly Block[], id: string): TreeResult {
  const loc = findLocation(tree, id);
  if (!loc || !loc.parentId) return { ok: false, error: "Element not found" };
  const sibs = findBlock(tree, loc.parentId)?.children ?? [];
  const cand = [sibs[loc.index - 1], sibs[loc.index + 1]].find((b) => b && isContainerType(b.type));
  if (!cand) return { ok: false, error: "No container next to this element" };
  return moveBlock(tree, id, cand.id, cand.children?.length ?? 0);
}

export function duplicateElement(tree: readonly Block[], id: string): TreeResult & { newId?: string } {
  if (id === rootId(tree)) return { ok: false, error: "The section itself cannot be duplicated" };
  return duplicateBlock(tree, id);
}

export function deleteElement(tree: readonly Block[], id: string): Block[] {
  return id === rootId(tree) ? (tree as Block[]) : removeBlock(tree, id);
}

/** Bulk delete for multi-select; the root is always protected. */
export function deleteMany(tree: readonly Block[], ids: readonly string[]): Block[] {
  return ids.reduce<Block[]>((t, id) => deleteElement(t, id), tree as Block[]);
}

/**
 * Bulk duplicate for multi-select; each duplicate lands right after its source.
 * Skips ids that no longer resolve (e.g. stale selection after an undo/redo) instead of aborting the whole batch.
 */
export function duplicateMany(tree: readonly Block[], ids: readonly string[]): TreeResult & { newIds?: string[] } {
  let t = tree as Block[];
  const newIds: string[] = [];
  for (const id of ids) {
    if (id === rootId(t)) continue;
    const r = duplicateBlock(t, id);
    if (!r.ok) continue;
    t = r.tree;
    if (r.newId) newIds.push(r.newId);
  }
  return { ok: true, tree: t, newIds };
}

/**
 * Bulk move for multi-select: each id lands at consecutive indices starting at `spot`, in the given order.
 * Skips ids that no longer resolve instead of aborting the whole batch.
 */
export function moveMany(tree: readonly Block[], ids: readonly string[], spot: Spot): TreeResult {
  let t = tree as Block[];
  let index = spot.index;
  for (const id of ids) {
    const r = moveElement(t, id, { parentId: spot.parentId, index });
    if (!r.ok) continue;
    t = r.tree;
    index++;
  }
  return { ok: true, tree: t };
}

export function setProp(tree: readonly Block[], id: string, name: string, value: unknown): Block[] {
  return mapBlock(tree, id, (b) => ({ ...b, props: { ...b.props, [name]: value } }));
}

export function setStyleProp(tree: readonly Block[], id: string, name: string, value: unknown): Block[] {
  return mapBlock(tree, id, (b) => {
    const style = b.props.style && typeof b.props.style === "object" && !Array.isArray(b.props.style) ? { ...(b.props.style as Record<string, unknown>) } : {};
    if (value === undefined) delete style[name];
    else style[name] = value;
    return { ...b, props: { ...b.props, style } };
  });
}

/** The finished design as a one-block list with fresh ids, or an error when it is empty. */
export function finishDesign(tree: readonly Block[], name: string): { ok: true; blocks: Block[]; name: string } | { ok: false; error: string } {
  const root = rootOf(tree);
  if (!root || !root.children?.length) return { ok: false, error: "Add at least one element first" };
  const label = name.trim().slice(0, 60) || "My section";
  return { ok: true, blocks: [cloneWithNewIds({ ...root, props: { ...root.props, label } })], name: label };
}
