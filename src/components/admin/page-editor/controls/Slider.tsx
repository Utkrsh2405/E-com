"use client";

import { useId } from "react";
import type { ZodType } from "zod";
import { cn } from "@/components/ui";
import { NumberInput, clampNum } from "./NumberInput";
import { useDraft } from "./useDraft";

/** Range + number combo. The slider commits debounced so dragging does not flood the undo history. */
export function Slider({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  unit,
  schema,
  fallback,
  className,
  allowEmpty = false,
}: {
  label: string;
  value: number | undefined;
  onChange: (v: number | undefined) => void;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  schema?: ZodType;
  /** Slider position shown while the value is unset. */
  fallback?: number;
  className?: string;
  allowEmpty?: boolean;
}) {
  const id = useId();
  const { draft, set, flush } = useDraft<number | undefined>(value, onChange, 120);
  const pos = clampNum(draft ?? fallback ?? min, min, max);
  return (
    <div className={cn("min-w-0", className)}>
      <label htmlFor={id} className="mb-1 block text-xs font-medium text-muted">
        {label}
      </label>
      <div className="flex items-center gap-2">
        <input
          id={id}
          type="range"
          min={min}
          max={max}
          step={step}
          value={pos}
          aria-valuetext={`${pos}${unit ?? ""}`}
          onChange={(e) => set(Number(e.target.value))}
          onPointerUp={flush}
          onBlur={flush}
          className="h-2 min-w-0 flex-1 cursor-pointer accent-[var(--accent)]"
        />
        <NumberInput label={`${label} value`} compact value={draft} onChange={(v) => set(v, true)} min={min} max={max} step={step} unit={unit} schema={schema} allowEmpty={allowEmpty} className="w-[4.75rem] shrink-0" />
      </div>
    </div>
  );
}
