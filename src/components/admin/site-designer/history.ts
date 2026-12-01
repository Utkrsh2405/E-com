/** Pure undo/redo state with coalescing of rapid edits (typing) into one step. */
export type Hist<T> = { past: T[]; present: T; future: T[]; stamp: number };

export const COALESCE_MS = 700;
export const MAX_PAST = 50;

export const initHistory = <T>(present: T): Hist<T> => ({ past: [], present, future: [], stamp: 0 });

/** step:true always creates a new undo step (presets, deletes); otherwise quick consecutive edits merge. */
export function pushHistory<T>(h: Hist<T>, next: T, now: number, step = false): Hist<T> {
  const merge = !step && now - h.stamp < COALESCE_MS && h.past.length > 0;
  return { past: merge ? h.past : [...h.past.slice(-(MAX_PAST - 1)), h.present], present: next, future: [], stamp: now };
}
export function undoHistory<T>(h: Hist<T>): Hist<T> {
  return h.past.length ? { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future], stamp: 0 } : h;
}
export function redoHistory<T>(h: Hist<T>): Hist<T> {
  return h.future.length ? { past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1), stamp: 0 } : h;
}
