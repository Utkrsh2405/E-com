"use client";

import { useEffect, useRef } from "react";
import { flatten, type Block } from "@/components/blocks/tree";
import { addedIds } from "../simple/insert";

/**
 * When a section appears (added, duplicated, pasted) scroll it into view and flash it briefly.
 * The first render and undo/redo of unrelated edits never flash. Animation is disabled by CSS for reduced motion.
 */
export function useInsertFlash(frameDoc: Document | null, tree: Block[]) {
  const prev = useRef<string[] | null>(null);
  useEffect(() => {
    const ids = flatten(tree).map((b) => b.id);
    const before = prev.current;
    prev.current = ids;
    if (!before || !frameDoc) return;
    const added = addedIds(before, ids);
    if (!added.length || added.length > 12) return; // big template inserts / reloads: skip the flash
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const raf = requestAnimationFrame(() => {
      const el = frameDoc.querySelector<HTMLElement>(`[data-block-id="${CSS.escape(added[0])}"]`);
      if (!el) return;
      el.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
      if (reduce) return;
      el.setAttribute("data-pe-flash", "");
      setTimeout(() => el.removeAttribute("data-pe-flash"), 1200);
    });
    return () => cancelAnimationFrame(raf);
  }, [frameDoc, tree]);
}
