"use client";

import { useRef, type KeyboardEvent, type PointerEvent as RPointerEvent } from "react";
import { NumberInput } from "./NumberInput";
import { useDraft } from "./useDraft";

/** Circular angle control (0-360, CSS convention: 0 = up, clockwise) with keyboard support and a numeric input. */
export function AngleDial({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const { draft, set, flush } = useDraft<number | undefined>(value, (v) => v !== undefined && onChange(v), 100);
  const angle = draft ?? 0;

  const fromPointer = (e: RPointerEvent) => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    const dx = e.clientX - (r.left + r.width / 2);
    const dy = e.clientY - (r.top + r.height / 2);
    let deg = Math.round((Math.atan2(dx, -dy) * 180) / Math.PI);
    if (deg < 0) deg += 360;
    set(deg);
  };
  const onKey = (e: KeyboardEvent) => {
    const step = e.shiftKey ? 15 : 1;
    let n = angle;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") n += step;
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") n -= step;
    else if (e.key === "Home") n = 0;
    else if (e.key === "End") n = 360;
    else return;
    e.preventDefault();
    set(Math.min(360, Math.max(0, n)));
  };
  return (
    <div className="flex items-end gap-3">
      <div
        ref={ref}
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={360}
        aria-valuenow={angle}
        aria-valuetext={`${angle} degrees`}
        onKeyDown={onKey}
        onBlur={flush}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          fromPointer(e);
        }}
        onPointerMove={(e) => e.buttons === 1 && fromPointer(e)}
        onPointerUp={flush}
        className="relative h-12 w-12 shrink-0 cursor-pointer touch-none rounded-full border border-border-strong bg-surface focus-visible:outline-2 focus-visible:outline-ring"
      >
        <span className="absolute left-1/2 top-1/2 h-0.5 w-5 origin-left rounded bg-accent" style={{ transform: `rotate(${angle - 90}deg)` }} />
        <span className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent" />
      </div>
      <NumberInput label="Angle" value={angle} onChange={(v) => set(v ?? 0, true)} min={0} max={360} unit="deg" allowEmpty={false} className="w-24" />
    </div>
  );
}
