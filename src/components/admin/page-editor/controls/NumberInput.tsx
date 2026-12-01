"use client";

import { useCallback, useId, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import type { ZodType } from "zod";
import { Input, cn } from "@/components/ui";
import { useDraft } from "./useDraft";

export const clampNum = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/** First zod message for a value, or null when valid. Used to show the model's own validation text. */
export function schemaMessage(schema: ZodType | undefined, v: unknown): string | null {
  if (!schema) return null;
  const r = schema.safeParse(v);
  return r.success ? null : (r.error.issues[0]?.message ?? "Invalid value");
}

type Props = {
  label: string;
  value: number | undefined;
  onChange: (v: number | undefined) => void;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  /** zod schema from the block model, used for validation messages. */
  schema?: ZodType;
  placeholder?: string;
  /** Hide the visible label (still used as the accessible name). */
  compact?: boolean;
  /** Dragging the label horizontally scrubs the value. */
  scrub?: boolean;
  /** Allow clearing to "unset". */
  allowEmpty?: boolean;
  className?: string;
  onFocus?: () => void;
};

/** Number input: debounced commit, clamped to [min, max], model validation message, drag-to-scrub on the label. */
export function NumberInput({ label, value, onChange, min, max, step = 1, unit, schema, placeholder, compact, scrub, allowEmpty = true, className, onFocus }: Props) {
  const id = useId();
  const [text, setText] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const { draft, set, flush } = useDraft<number | undefined>(value, onChange, 250);
  const shown = text ?? (draft === undefined ? "" : String(draft));
  const dragRef = useRef<{ x: number; start: number; moved: boolean } | null>(null);

  const apply = useCallback(
    (raw: string) => {
      setText(raw);
      if (raw.trim() === "" || raw === "-") {
        setMsg(null);
        if (allowEmpty && raw === "") set(undefined);
        return;
      }
      const n = Number(raw);
      if (!Number.isFinite(n)) {
        setMsg("Enter a number");
        return;
      }
      const rounded = step >= 1 ? Math.round(n) : n;
      const m = rounded < min || rounded > max ? (schemaMessage(schema, rounded) ?? `Use a value from ${min} to ${max}`) : null;
      setMsg(m ? `${m} (clamped to ${min}-${max})` : null);
      set(clampNum(rounded, min, max));
    },
    [allowEmpty, max, min, schema, set, step],
  );

  const blur = () => {
    setText(null);
    setMsg(null);
    flush();
  };

  const onDown = (e: RPointerEvent<HTMLLabelElement>) => {
    if (!scrub) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { x: e.clientX, start: draft ?? Math.max(min, 0), moved: false };
  };
  const onMove = (e: RPointerEvent<HTMLLabelElement>) => {
    const d = dragRef.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    if (!d.moved && Math.abs(dx) < 3) return;
    d.moved = true;
    set(clampNum(Math.round(d.start + dx / 2), min, max));
    setText(null);
    setMsg(null);
  };
  const onUp = () => {
    if (dragRef.current?.moved) flush();
    dragRef.current = null;
  };

  return (
    <div className={cn("min-w-0", className)}>
      <label
        htmlFor={id}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        title={scrub ? "Drag left or right to change the value" : undefined}
        className={cn("mb-1 block select-none text-xs font-medium text-muted", scrub && "cursor-ew-resize touch-none", compact && "sr-only")}
      >
        {label}
      </label>
      <div className="relative">
        <Input
          id={id}
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          step={step}
          value={shown}
          placeholder={placeholder ?? "-"}
          aria-invalid={msg ? true : undefined}
          aria-describedby={msg ? `${id}-err` : undefined}
          onFocus={onFocus}
          onChange={(e) => apply(e.target.value)}
          onBlur={blur}
          className={cn("h-8 px-2 text-[13px]", unit && "pr-7")}
        />
        {unit && <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-muted">{unit}</span>}
      </div>
      {msg && (
        <p id={`${id}-err`} role="alert" className="mt-1 text-[11px] text-danger">
          {msg}
        </p>
      )}
    </div>
  );
}
