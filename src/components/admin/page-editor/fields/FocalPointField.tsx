/* eslint-disable @next/next/no-img-element -- media hosts are admin-configured */
"use client";

import { memo, useRef, type KeyboardEvent, type PointerEvent as RPointerEvent } from "react";
import { isSafeUrl } from "@/components/blocks/safe-core";
import { NumberInput } from "../controls/NumberInput";
import { useDraft } from "../controls/useDraft";
import { isObj } from "../util";
import { FieldShell } from "./FieldShell";
import { useBlockProps, type FieldProps } from "./env";

type Pt = { x: number; y: number };
const clamp = (n: number) => Math.min(100, Math.max(0, Math.round(n)));

/** Focal point picker: click or drag the dot on the image thumbnail (keyboard: arrows, Shift = 10%) -> x% / y%. */
export const FocalPointField = memo(function FocalPointField({ spec, value, onChange }: FieldProps) {
  const props = useBlockProps();
  const img = isObj(props.image) ? props.image : {};
  const url = typeof img.url === "string" && isSafeUrl(img.url) ? img.url : "";
  const v = isObj(value) ? value : {};
  const cur: Pt = { x: typeof v.x === "number" ? v.x : 50, y: typeof v.y === "number" ? v.y : 50 };
  const { draft, set, flush } = useDraft<Pt>(cur, onChange as (p: Pt) => void, 120);
  const ref = useRef<HTMLDivElement>(null);

  const fromPointer = (e: RPointerEvent) => {
    const r = ref.current?.getBoundingClientRect();
    if (!r || !r.width || !r.height) return;
    set({ x: clamp(((e.clientX - r.left) / r.width) * 100), y: clamp(((e.clientY - r.top) / r.height) * 100) });
  };
  const onKey = (e: KeyboardEvent) => {
    const s = e.shiftKey ? 10 : 1;
    const d: Record<string, Pt> = { ArrowLeft: { x: -s, y: 0 }, ArrowRight: { x: s, y: 0 }, ArrowUp: { x: 0, y: -s }, ArrowDown: { x: 0, y: s } };
    const m = d[e.key];
    if (!m) return;
    e.preventDefault();
    set({ x: clamp(draft.x + m.x), y: clamp(draft.y + m.y) }, true);
  };
  return (
    <FieldShell label={spec.label} help={spec.help} as="fieldset">
      <div className="space-y-2 rounded-lg border border-border bg-surface-muted/40 p-2">
        {url ? (
          <div
            ref={ref}
            role="application"
            aria-label={`Focal point picker. Currently ${draft.x}% across, ${draft.y}% down. Use arrow keys to move.`}
            tabIndex={0}
            onKeyDown={onKey}
            onBlur={flush}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              fromPointer(e);
            }}
            onPointerMove={(e) => e.buttons === 1 && fromPointer(e)}
            onPointerUp={flush}
            className="relative mx-auto max-h-56 w-fit max-w-full cursor-crosshair touch-none overflow-hidden rounded-md border border-border focus-visible:outline-2 focus-visible:outline-ring"
          >
            <img src={url} alt="" draggable={false} className="block max-h-56 max-w-full select-none" />
            <span aria-hidden="true" className="pointer-events-none absolute h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-accent shadow-[0_0_0_1px_rgba(0,0,0,.5)]" style={{ left: `${draft.x}%`, top: `${draft.y}%` }} />
          </div>
        ) : (
          <p className="py-4 text-center text-xs text-muted">Choose an image first to set its focal point.</p>
        )}
        <div className="grid grid-cols-2 gap-2">
          <NumberInput label="X (%)" value={draft.x} min={0} max={100} unit="%" allowEmpty={false} onChange={(n) => n !== undefined && set({ x: n, y: draft.y }, true)} />
          <NumberInput label="Y (%)" value={draft.y} min={0} max={100} unit="%" allowEmpty={false} onChange={(n) => n !== undefined && set({ x: draft.x, y: n }, true)} />
        </div>
      </div>
    </FieldShell>
  );
});
