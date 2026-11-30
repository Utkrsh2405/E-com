"use client";

import { useCallback, useState, type DragEvent } from "react";

type Over = { index: number; after: boolean } | null;

/**
 * Native HTML5 drag-and-drop reordering. Spread `handleProps(i)` on a grip element and `itemProps(i)` on the row.
 * `indicator(i)` tells which edge of row i should show the drop line. Keyboard users get move up/down buttons elsewhere.
 */
export function useSortable(onMove: (from: number, to: number) => void, horizontal = false) {
  const [drag, setDrag] = useState<number | null>(null);
  const [over, setOver] = useState<Over>(null);

  const reset = useCallback(() => {
    setDrag(null);
    setOver(null);
  }, []);

  const handleProps = (i: number) => ({
    draggable: true,
    onDragStart: (e: DragEvent<HTMLElement>) => {
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", String(i));
      const row = e.currentTarget.closest("[data-sortable-item]");
      if (row) e.dataTransfer.setDragImage(row, 12, 12);
      setDrag(i);
    },
    onDragEnd: reset,
  });

  const itemProps = (i: number) => ({
    "data-sortable-item": "",
    onDragOver: (e: DragEvent<HTMLElement>) => {
      if (drag === null) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      const r = e.currentTarget.getBoundingClientRect();
      const after = horizontal ? e.clientX > r.left + r.width / 2 : e.clientY > r.top + r.height / 2;
      setOver((o) => (o && o.index === i && o.after === after ? o : { index: i, after }));
    },
    onDrop: (e: DragEvent<HTMLElement>) => {
      if (drag === null || !over) return;
      e.preventDefault();
      const pos = over.after ? over.index + 1 : over.index;
      const to = pos > drag ? pos - 1 : pos;
      reset();
      if (to !== drag) onMove(drag, to);
    },
  });

  const indicator = (i: number): "before" | "after" | null => {
    if (drag === null || !over || over.index !== i) return null;
    const pos = over.after ? i + 1 : i;
    // Dropping at the dragged row's own position is a no-op: hide the line.
    if (pos === drag || pos === drag + 1) return null;
    return over.after ? "after" : "before";
  };

  return { handleProps, itemProps, indicator, dragging: drag };
}

/** Tailwind classes for the drop indicator line on a row (row must be `relative`). */
export function indicatorClass(kind: "before" | "after" | null, horizontal = false): string {
  if (!kind) return "";
  if (horizontal)
    return kind === "before"
      ? "before:absolute before:-left-1.5 before:inset-y-0 before:w-0.5 before:bg-accent"
      : "after:absolute after:-right-1.5 after:inset-y-0 after:w-0.5 after:bg-accent";
  return kind === "before"
    ? "before:absolute before:-top-1 before:inset-x-0 before:h-0.5 before:bg-accent"
    : "after:absolute after:-bottom-1 after:inset-x-0 after:h-0.5 after:bg-accent";
}
