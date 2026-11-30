const EDGE = 48;
const MAX_STEP = 22;

/** Scroll `el` when the pointer (client coords) is near its top/bottom edge. Call from dragover (fires ~every 50ms). */
export function autoScrollY(el: Element | null | undefined, clientY: number, viewportTop?: number, viewportBottom?: number) {
  if (!el) return;
  const r = el.getBoundingClientRect();
  const top = viewportTop ?? r.top;
  const bottom = viewportBottom ?? r.bottom;
  const dTop = clientY - top;
  const dBottom = bottom - clientY;
  if (dTop >= 0 && dTop < EDGE) el.scrollTop -= Math.ceil(((EDGE - dTop) / EDGE) * MAX_STEP);
  else if (dBottom >= 0 && dBottom < EDGE) el.scrollTop += Math.ceil(((EDGE - dBottom) / EDGE) * MAX_STEP);
}
