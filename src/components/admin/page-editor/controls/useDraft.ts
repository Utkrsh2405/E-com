"use client";

import { useCallback, useEffect, useRef, useState } from "react";

function sameValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
}

/**
 * Local draft state that commits to the parent after a debounce (and on blur / unmount via `flush`).
 * The draft follows external value changes whenever nothing is pending.
 */
export function useDraft<T>(value: T, commit: (v: T) => void, delay = 250) {
  const [draft, setDraft] = useState<T>(value);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<{ v: T } | null>(null);
  const commitRef = useRef(commit);
  useEffect(() => {
    commitRef.current = commit;
  });
  useEffect(() => {
    if (pending.current) return;
    // Parents often pass a fresh-but-equal object/array each render. Returning `prev` makes React bail out,
    // otherwise this effect would loop forever ("Maximum update depth exceeded").
    setDraft((prev) => (sameValue(prev, value) ? prev : value));
  }, [value]);

  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const p = pending.current;
    pending.current = null;
    if (p) commitRef.current(p.v);
  }, []);

  const set = useCallback(
    (v: T, immediate = false) => {
      setDraft(v);
      pending.current = { v };
      if (timer.current) clearTimeout(timer.current);
      if (immediate) flush();
      else timer.current = setTimeout(flush, delay);
    },
    [delay, flush],
  );

  useEffect(() => flush, [flush]);
  return { draft, set, flush };
}
