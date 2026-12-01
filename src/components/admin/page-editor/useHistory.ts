"use client";

import { useCallback, useState } from "react";
import type { Block } from "@/components/blocks/registry";

export const HISTORY_LIMIT = 100;

type State = { past: Block[][]; present: Block[]; future: Block[][]; key: string | null; at: number };

/**
 * Undo/redo over the whole blocks array (immutable states, so unchanged blocks keep their identity).
 * `commit(fn, key)` coalesces rapid edits that share a key (typing in one field) into one history step.
 */
export function useHistory(initial: Block[]) {
  const [s, setS] = useState<State>({ past: [], present: initial, future: [], key: null, at: 0 });

  const commit = useCallback((fn: (b: Block[]) => Block[], key?: string) => {
    setS((cur) => {
      const next = fn(cur.present);
      if (next === cur.present) return cur;
      const now = Date.now();
      const merge = !!key && key === cur.key && now - cur.at < 1000;
      return {
        past: merge ? cur.past : [...cur.past, cur.present].slice(-HISTORY_LIMIT),
        present: next,
        future: [],
        key: key ?? null,
        at: now,
      };
    });
  }, []);

  const undo = useCallback(() => {
    setS((c) => {
      if (!c.past.length) return c;
      const prev = c.past[c.past.length - 1];
      return { past: c.past.slice(0, -1), present: prev, future: [c.present, ...c.future].slice(0, HISTORY_LIMIT), key: null, at: 0 };
    });
  }, []);

  const redo = useCallback(() => {
    setS((c) => {
      if (!c.future.length) return c;
      const [next, ...rest] = c.future;
      return { past: [...c.past, c.present].slice(-HISTORY_LIMIT), present: next, future: rest, key: null, at: 0 };
    });
  }, []);

  return { blocks: s.present, commit, undo, redo, canUndo: s.past.length > 0, canRedo: s.future.length > 0 };
}
