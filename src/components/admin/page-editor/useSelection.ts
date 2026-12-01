"use client";

import { useCallback, useMemo, useState } from "react";
import { flatten, type Block } from "@/components/blocks/tree";

export type Selection = {
  /** All selected ids that still exist, in selection order. */
  ids: string[];
  /** The block shown in the inspector (last one selected). */
  primary: string | null;
  has: (id: string) => boolean;
  /** Select one block, or toggle it in the multi-selection (shift / cmd / ctrl click). */
  select: (id: string | null, opts?: { toggle?: boolean }) => void;
  set: (ids: string[], primary?: string | null) => void;
};

/** Multi-select state over the block tree. Ids that vanish from the tree (delete, undo) drop out automatically. */
export function useSelection(tree: Block[], initial: string | null = null): Selection {
  const [state, setState] = useState<{ ids: string[]; primary: string | null }>({ ids: initial ? [initial] : [], primary: initial });
  const exists = useMemo(() => new Set(flatten(tree).map((b) => b.id)), [tree]);

  const ids = useMemo(() => state.ids.filter((i) => exists.has(i)), [state.ids, exists]);
  const primary = state.primary && exists.has(state.primary) ? state.primary : (ids[ids.length - 1] ?? null);

  const select = useCallback((id: string | null, opts?: { toggle?: boolean }) => {
    setState((cur) => {
      if (id === null) return { ids: [], primary: null };
      if (opts?.toggle) {
        if (cur.ids.includes(id)) {
          const next = cur.ids.filter((x) => x !== id);
          return { ids: next, primary: cur.primary === id ? (next[next.length - 1] ?? null) : cur.primary };
        }
        return { ids: [...cur.ids, id], primary: id };
      }
      return { ids: [id], primary: id };
    });
  }, []);

  const set = useCallback((next: string[], p?: string | null) => setState({ ids: next, primary: p === undefined ? (next[next.length - 1] ?? null) : p }), []);
  const has = useCallback((id: string) => ids.includes(id), [ids]);

  return useMemo(() => ({ ids, primary, has, select, set }), [ids, primary, has, select, set]);
}
