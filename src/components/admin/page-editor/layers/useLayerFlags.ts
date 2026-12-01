"use client";

import { useCallback, useMemo, useState } from "react";
import { removeBlock, type Block } from "@/components/blocks/tree";

const toggleIn = (s: Set<string>, id: string) => {
  const n = new Set(s);
  if (!n.delete(id)) n.add(id);
  return n;
};

/**
 * Editor-only layer state (never persisted): hidden blocks (omitted from the canvas preview only), locked blocks
 * (cannot be moved, deleted or edited on the canvas) and collapsed containers in the layers tree.
 */
export function useLayerFlags() {
  const [hidden, setHidden] = useState<Set<string>>(() => new Set());
  const [locked, setLocked] = useState<Set<string>>(() => new Set());
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());

  const toggleHidden = useCallback((id: string) => setHidden((s) => toggleIn(s, id)), []);
  const toggleLocked = useCallback((id: string) => setLocked((s) => toggleIn(s, id)), []);
  const toggleCollapsed = useCallback((id: string) => setCollapsed((s) => toggleIn(s, id)), []);
  const expand = useCallback((id: string) => setCollapsed((s) => (s.has(id) ? toggleIn(s, id) : s)), []);
  const collapse = useCallback((id: string) => setCollapsed((s) => (s.has(id) ? s : toggleIn(s, id))), []);

  return useMemo(
    () => ({ hidden, locked, collapsed, toggleHidden, toggleLocked, toggleCollapsed, expand, collapse }),
    [hidden, locked, collapsed, toggleHidden, toggleLocked, toggleCollapsed, expand, collapse],
  );
}

export type LayerFlags = ReturnType<typeof useLayerFlags>;

/** The tree minus hidden blocks (cached by the caller via useMemo). Returns the same reference when nothing is hidden. */
export function withoutHidden(tree: Block[], hidden: ReadonlySet<string>): Block[] {
  if (!hidden.size) return tree;
  let out = tree;
  for (const id of hidden) out = removeBlock(out, id);
  return out;
}
