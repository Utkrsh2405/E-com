"use client";

import { useId } from "react";
import { POSITIONS_9 } from "@/components/blocks/shared";

const NAMES: Record<string, string> = {
  "top-left": "Top left",
  top: "Top",
  "top-right": "Top right",
  left: "Left",
  center: "Center",
  right: "Right",
  "bottom-left": "Bottom left",
  bottom: "Bottom",
  "bottom-right": "Bottom right",
};

/** 3x3 position picker (radio group). */
export function PositionGrid({ label, value, onChange }: { label: string; value: string; onChange: (v: (typeof POSITIONS_9)[number]) => void }) {
  const name = useId();
  return (
    <fieldset className="space-y-1.5 border-0 p-0">
      <legend className="p-0 text-xs font-medium text-muted">{label}</legend>
      <div className="grid w-24 grid-cols-3 gap-1">
        {POSITIONS_9.map((p) => (
          <label key={p} title={NAMES[p]} className="block">
            <input type="radio" name={name} value={p} checked={value === p} onChange={() => onChange(p)} className="peer sr-only" aria-label={NAMES[p]} />
            <span className="block h-7 cursor-pointer rounded border border-border-strong bg-surface hover:bg-surface-muted peer-checked:border-accent peer-checked:bg-accent peer-focus-visible:outline-2 peer-focus-visible:outline-ring" />
          </label>
        ))}
      </div>
    </fieldset>
  );
}
