/** Where a new section goes. `parentId: null` is the top level of the page. */
export type InsertSpot = { parentId: string | null; index: number };

/** Spot for the "+" dot sitting after row `rowIndex` (-1 = above the first row). Clamped to the page length. */
export function spotBetween(rowIndex: number, length: number): InsertSpot {
  return { parentId: null, index: Math.max(0, Math.min(length, rowIndex + 1)) };
}

/** Where the main "Add section" button inserts: after the selected top-level section, else at the end. */
export function spotForAddButton(topLevelIds: readonly string[], selectedTopId: string | null): InsertSpot {
  const i = selectedTopId ? topLevelIds.indexOf(selectedTopId) : -1;
  return { parentId: null, index: i >= 0 ? i + 1 : topLevelIds.length };
}

/** Top-level ancestor id of a block (or the block itself when it is top level). */
export function topLevelOf(tree: readonly { id: string; children?: readonly unknown[] }[], id: string | null): string | null {
  if (!id) return null;
  type N = { id: string; children?: readonly unknown[] };
  const has = (n: N): boolean => n.id === id || (n.children ?? []).some((c) => has(c as N));
  return tree.find(has)?.id ?? null;
}

/** New ids that appeared between two id lists (used to flash freshly inserted sections). */
export function addedIds(before: Iterable<string>, after: readonly string[]): string[] {
  const b = new Set(before);
  return after.filter((i) => !b.has(i));
}
