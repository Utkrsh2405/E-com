"use client";

import { useEffect, useState } from "react";
import type { Box } from "./locate";

export type RectMap = Map<string, Box>;

const same = (a: RectMap, b: RectMap) => {
  if (a.size !== b.size) return false;
  for (const [k, v] of a) {
    const w = b.get(k);
    if (!w || w.left !== v.left || w.top !== v.top || w.width !== v.width || w.height !== v.height) return false;
  }
  return true;
};

/**
 * Live rectangles (relative to `root`) of every `[data-block-id]` element inside it. Recomputed on layout changes
 * (resize / DOM mutation / image load / window resize), at most once per frame, and only published when something moved.
 */
export function useBlockRects(root: HTMLElement | null, enabled: boolean, rev: unknown): { rects: RectMap; width: number } {
  const [rects, setRects] = useState<RectMap>(() => new Map());
  const [width, setWidth] = useState(0);

  useEffect(() => {
    if (!root || !enabled) return;
    const win = root.ownerDocument.defaultView ?? window;
    let raf = 0;
    const measure = () => {
      raf = 0;
      const o = root.getBoundingClientRect();
      const next: RectMap = new Map();
      root.querySelectorAll<HTMLElement>("[data-block-id]").forEach((el) => {
        const r = el.getBoundingClientRect();
        next.set(el.dataset.blockId as string, { left: r.left - o.left, top: r.top - o.top, width: r.width, height: r.height });
      });
      setRects((cur) => (same(cur, next) ? cur : next));
      setWidth(o.width);
    };
    const schedule = () => {
      if (!raf) raf = win.requestAnimationFrame(measure);
    };
    schedule();
    const ro = new ResizeObserver(schedule);
    ro.observe(root);
    const mo = new MutationObserver(schedule);
    mo.observe(root, { childList: true, subtree: true, attributes: true, characterData: true });
    root.addEventListener("load", schedule, true);
    win.addEventListener("resize", schedule);
    root.ownerDocument.fonts?.ready.then(schedule).catch(() => {});
    return () => {
      if (raf) win.cancelAnimationFrame(raf);
      ro.disconnect();
      mo.disconnect();
      root.removeEventListener("load", schedule, true);
      win.removeEventListener("resize", schedule);
    };
  }, [root, enabled, rev]);

  return { rects, width };
}
