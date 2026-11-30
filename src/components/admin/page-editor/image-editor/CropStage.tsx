"use client";

import { memo, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as RPointerEvent } from "react";
import { dragCrop, type Handle, type Rect } from "./pipeline";

const HANDLES: { h: Handle; cls: string; cursor: string }[] = [
  { h: "nw", cls: "-left-1.5 -top-1.5", cursor: "nwse-resize" },
  { h: "n", cls: "left-1/2 -top-1.5 -translate-x-1/2", cursor: "ns-resize" },
  { h: "ne", cls: "-right-1.5 -top-1.5", cursor: "nesw-resize" },
  { h: "e", cls: "-right-1.5 top-1/2 -translate-y-1/2", cursor: "ew-resize" },
  { h: "se", cls: "-bottom-1.5 -right-1.5", cursor: "nwse-resize" },
  { h: "s", cls: "-bottom-1.5 left-1/2 -translate-x-1/2", cursor: "ns-resize" },
  { h: "sw", cls: "-bottom-1.5 -left-1.5", cursor: "nesw-resize" },
  { h: "w", cls: "-left-1.5 top-1/2 -translate-y-1/2", cursor: "ew-resize" },
];

type Props = {
  /** Work-space size (after rotate/flip). */
  ww: number;
  wh: number;
  /** Canvas holding the preview bitmap of the whole work image (drawn by the parent). */
  previewRef: React.RefObject<HTMLCanvasElement | null>;
  crop: Rect;
  onCrop: (r: Rect) => void;
  ratio: number | null;
  zoom: number;
  pan: { x: number; y: number };
  onPan: (p: { x: number; y: number }) => void;
};

/** Preview canvas with a draggable / resizable crop box (pointer + keyboard), zoom and pan. */
export const CropStage = memo(function CropStage({ ww, wh, previewRef, crop, onCrop, ratio, zoom, pan, onPan }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 600, h: 420 });
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const fit = Math.max(0.01, Math.min((size.w - 24) / ww, (size.h - 24) / wh));
  const scale = fit * zoom;
  const left = (size.w - ww * scale) / 2 + pan.x;
  const top = (size.h - wh * scale) / 2 + pan.y;
  const drag = useRef<{ h: Handle; x: number; y: number; start: Rect } | null>(null);
  const panDrag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);

  const down = (h: Handle) => (e: RPointerEvent) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { h, x: e.clientX, y: e.clientY, start: crop };
  };
  const move = (e: RPointerEvent) => {
    const d = drag.current;
    if (!d) return;
    onCrop(dragCrop(d.start, d.h, (e.clientX - d.x) / scale, (e.clientY - d.y) / scale, ww, wh, ratio));
  };
  const up = () => {
    drag.current = null;
  };

  const key = (e: KeyboardEvent) => {
    const step = (e.shiftKey ? 10 : 1) / Math.max(scale, 0.05);
    const map: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const m = map[e.key];
    if (m) {
      e.preventDefault();
      // Ctrl/Cmd + arrows resize from the bottom-right corner; plain arrows move.
      onCrop(dragCrop(crop, e.ctrlKey || e.metaKey ? "se" : "move", m[0], m[1], ww, wh, ratio));
    }
  };

  const bgDown = (e: RPointerEvent) => {
    if (e.target !== e.currentTarget) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    panDrag.current = { x: e.clientX, y: e.clientY, ox: pan.x, oy: pan.y };
  };
  const bgMove = (e: RPointerEvent) => {
    const p = panDrag.current;
    if (p) onPan({ x: p.ox + e.clientX - p.x, y: p.oy + e.clientY - p.y });
  };

  return (
    <div
      ref={box}
      onPointerDown={bgDown}
      onPointerMove={bgMove}
      onPointerUp={() => (panDrag.current = null)}
      className="relative h-[46vh] min-h-64 w-full touch-none select-none overflow-hidden rounded-lg bg-[repeating-conic-gradient(#d4d4d8_0%_25%,#f4f4f5_0%_50%)] bg-[length:16px_16px] lg:h-[60vh]"
      style={{ cursor: zoom > 1 ? "grab" : "default" }}
    >
      <canvas ref={previewRef} aria-label="Image preview" className="pointer-events-none absolute max-w-none" style={{ left, top, width: ww * scale, height: wh * scale }} />
      <div className="pointer-events-none absolute bg-black/50" style={{ left, top, width: ww * scale, height: wh * scale, clipPath: `polygon(0 0,100% 0,100% 100%,0 100%,0 0,${(crop.x / ww) * 100}% ${(crop.y / wh) * 100}%,${(crop.x / ww) * 100}% ${((crop.y + crop.h) / wh) * 100}%,${((crop.x + crop.w) / ww) * 100}% ${((crop.y + crop.h) / wh) * 100}%,${((crop.x + crop.w) / ww) * 100}% ${(crop.y / wh) * 100}%,${(crop.x / ww) * 100}% ${(crop.y / wh) * 100}%)` }} />
      <div
        role="group"
        tabIndex={0}
        aria-label={`Crop area ${Math.round(crop.w)} by ${Math.round(crop.h)} pixels. Arrow keys move it, Control plus arrow keys resize it, Shift for larger steps.`}
        onKeyDown={key}
        onPointerDown={down("move")}
        onPointerMove={move}
        onPointerUp={up}
        className="absolute cursor-move border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,.5)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        style={{ left: left + crop.x * scale, top: top + crop.y * scale, width: crop.w * scale, height: crop.h * scale }}
      >
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
          {Array.from({ length: 9 }).map((_, i) => (
            <span key={i} className="border border-white/30" />
          ))}
        </div>
        {HANDLES.map(({ h, cls, cursor }) => (
          <span key={h} aria-hidden="true" onPointerDown={down(h)} onPointerMove={move} onPointerUp={up} className={`absolute h-3 w-3 rounded-sm border border-black/60 bg-white ${cls}`} style={{ cursor, touchAction: "none" }} />
        ))}
      </div>
    </div>
  );
});
