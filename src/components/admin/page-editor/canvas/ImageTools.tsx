"use client";

import { useRef, useState, type PointerEvent as RPointerEvent } from "react";
import type { Block } from "@/components/blocks/tree";
import type { Box } from "./locate";

type Handle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";
const HANDLES: { h: Handle; x: 0 | 0.5 | 1; y: 0 | 0.5 | 1; cursor: string }[] = [
  { h: "nw", x: 0, y: 0, cursor: "nwse-resize" },
  { h: "n", x: 0.5, y: 0, cursor: "ns-resize" },
  { h: "ne", x: 1, y: 0, cursor: "nesw-resize" },
  { h: "e", x: 1, y: 0.5, cursor: "ew-resize" },
  { h: "se", x: 1, y: 1, cursor: "nwse-resize" },
  { h: "s", x: 0.5, y: 1, cursor: "ns-resize" },
  { h: "sw", x: 0, y: 1, cursor: "nesw-resize" },
  { h: "w", x: 0, y: 0.5, cursor: "ew-resize" },
];

const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));
const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);

type Props = {
  block: Block;
  root: HTMLElement;
  /** Block (section) rect relative to root; used to find the <img> and re-measure after every layout change. */
  blockBox: Box;
  locked: boolean;
  onProps: (id: string, values: Record<string, unknown>, key?: string) => void;
  /** Optional: when given, a floating "Change picture / Edit" pill appears over the image (the host opens the picker / editor). */
  onChangePicture?: (blockId: string) => void;
  onEditPicture?: (blockId: string) => void;
};

/** Resize handles + focal-point target for a selected Image block (pointer events with pointer capture). */
export function ImageTools({ block, root, blockBox, locked, onProps, onChangePicture, onEditPicture }: Props) {
  const [live, setLive] = useState<{ text: string } | null>(null);
  const [focalDrag, setFocalDrag] = useState(false);
  const start = useRef<{ x: number; y: number; w: number; h: number; cw: number; h0: Handle } | null>(null);

  const el = root.querySelector<HTMLElement>(`[data-block-id="${CSS.escape(block.id)}"]`);
  const img = el?.querySelector("img") ?? null;
  if (!el || !img || locked) return null;
  const o = root.getBoundingClientRect();
  const r = img.getBoundingClientRect();
  const box: Box = { left: r.left - o.left, top: r.top - o.top, width: r.width, height: r.height };
  void blockBox;

  const p = block.props;
  const widthMode = (p.widthMode as string) ?? "auto";
  const heightMode = (p.heightMode as string) ?? "auto";
  const align = (p.align as string) ?? "center";
  const focal = (p.focalPoint as { x?: number; y?: number } | undefined) ?? {};
  const fx = clamp(num(focal.x, 50), 0, 100);
  const fy = clamp(num(focal.y, 50), 0, 100);

  const containerWidth = () => {
    const fig = img.closest("figure");
    let c: HTMLElement | null = fig?.parentElement ?? null;
    if (c && c.tagName === "A") c = c.parentElement;
    return c?.getBoundingClientRect().width || el.clientWidth || r.width;
  };

  const down = (h: Handle) => (e: RPointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const rr = img.getBoundingClientRect();
    start.current = { x: e.clientX, y: e.clientY, w: rr.width, h: rr.height, cw: containerWidth(), h0: h };
  };

  const move = (e: RPointerEvent<HTMLDivElement>) => {
    const s = start.current;
    if (!s) return;
    const hd = s.h0;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    const factor = align === "center" ? 2 : 1;
    const horiz = hd.includes("e") || hd.includes("w");
    const vert = hd.includes("n") || hd.includes("s");
    const dw = hd.includes("e") ? dx * factor : hd.includes("w") ? -dx * factor : 0;
    const dh = hd.includes("s") ? dy : hd.includes("n") ? -dy : 0;
    const values: Record<string, unknown> = {};
    let newW = s.w;
    let newH = s.h;
    if (horiz) {
      newW = clamp(s.w + dw, 24, 2000);
      if (widthMode === "px") {
        values.width = Math.round(newW);
      } else {
        values.widthMode = "percent";
        values.width = clamp(Math.round((newW / s.cw) * 100), 1, 100);
        newW = (num(values.width, 100) / 100) * s.cw;
      }
    }
    const corner = horiz && vert;
    if (e.shiftKey && corner) {
      newH = newW * (s.h / s.w);
      if (heightMode === "px") values.height = clamp(Math.round(newH), 20, 2000);
    } else if (vert) {
      newH = clamp(s.h + dh, 20, 2000);
      values.heightMode = "px";
      values.height = Math.round(newH);
    } else if (horiz) {
      newH = heightMode === "px" ? s.h : newW * (s.h / s.w);
    }
    setLive({ text: values.widthMode === "percent" ? `${values.width}% (${Math.round(newW)} x ${Math.round(newH)} px)` : `${Math.round(newW)} x ${Math.round(newH)} px` });
    onProps(block.id, values, `resize:${block.id}`);
  };

  const up = (e: RPointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    start.current = null;
    setLive(null);
  };

  const focalMove = (e: RPointerEvent<HTMLDivElement>) => {
    if (!focalDrag) return;
    const rr = img.getBoundingClientRect();
    if (!rr.width || !rr.height) return;
    onProps(block.id, { focalPoint: { x: clamp(Math.round(((e.clientX - rr.left) / rr.width) * 100), 0, 100), y: clamp(Math.round(((e.clientY - rr.top) / rr.height) * 100), 0, 100) } }, `focal:${block.id}`);
  };

  const pill: React.CSSProperties = { height: 28, padding: "0 10px", border: 0, borderRadius: 6, background: "transparent", color: "#fff", font: "600 12px/1 system-ui,sans-serif", cursor: "pointer" };
  return (
    <>
      {(onChangePicture || onEditPicture) && !focalDrag && (
        <div role="toolbar" aria-label="Picture" style={{ position: "absolute", left: box.left + box.width / 2, top: Math.max(4, box.top + 8), transform: "translateX(-50%)", display: "flex", gap: 2, padding: 4, background: "#111827", borderRadius: 8, boxShadow: "0 4px 14px rgba(0,0,0,.25)", pointerEvents: "auto", zIndex: 5 }}>
          {onChangePicture && (
            <button type="button" style={pill} onClick={() => onChangePicture(block.id)}>
              Change picture
            </button>
          )}
          {onEditPicture && (
            <button type="button" style={pill} onClick={() => onEditPicture(block.id)}>
              Edit
            </button>
          )}
        </div>
      )}
      {focalDrag && <div style={{ position: "absolute", left: box.left, top: box.top, width: box.width, height: box.height, border: "2px dashed #fff", outline: "1px dashed #4f46e5", pointerEvents: "none", background: "rgba(79,70,229,.08)" }} />}
      <div
        role="slider"
        aria-label="Focal point (drag to set which part of the image stays visible)"
        aria-valuenow={fx}
        aria-valuetext={`${fx}% across, ${fy}% down`}
        title={`Focal point ${fx}%, ${fy}%`}
        onPointerDown={(e) => {
          e.preventDefault();
          e.stopPropagation();
          e.currentTarget.setPointerCapture(e.pointerId);
          setFocalDrag(true);
        }}
        onPointerMove={focalMove}
        onPointerUp={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
          setFocalDrag(false);
        }}
        style={{
          position: "absolute",
          left: box.left + (box.width * fx) / 100 - 9,
          top: box.top + (box.height * fy) / 100 - 9,
          width: 18,
          height: 18,
          borderRadius: 9999,
          border: "2px dashed #4f46e5",
          background: "rgba(255,255,255,.85)",
          boxShadow: "0 0 0 1px rgba(0,0,0,.25)",
          cursor: "crosshair",
          pointerEvents: "auto",
          touchAction: "none",
        }}
      />
      {HANDLES.map(({ h, x, y, cursor }) => (
        <div
          key={h}
          role="presentation"
          onPointerDown={down(h)}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          style={{
            position: "absolute",
            left: box.left + box.width * x - 5,
            top: box.top + box.height * y - 5,
            width: 10,
            height: 10,
            background: "#fff",
            border: "2px solid #4f46e5",
            borderRadius: 2,
            cursor,
            pointerEvents: "auto",
            touchAction: "none",
          }}
        />
      ))}
      {live && (
        <div style={{ position: "absolute", left: box.left + box.width / 2, top: box.top + box.height + 10, transform: "translateX(-50%)", background: "#111827", color: "#fff", font: "600 11px/1 system-ui,sans-serif", padding: "5px 8px", borderRadius: 6, whiteSpace: "nowrap", pointerEvents: "none" }}>
          {live.text}
        </div>
      )}
    </>
  );
}
