"use client";

import { useId, type ReactNode } from "react";
import { cn } from "@/components/ui";

export type SegOption<V extends string> = { value: V; label: ReactNode; title?: string };

/** Accessible segmented control built on native radios (arrow keys move the selection). */
export function Segmented<V extends string>({
  label,
  value,
  options,
  onChange,
  hideLabel,
  className,
}: {
  label: string;
  value: V | undefined;
  options: readonly SegOption<V>[];
  onChange: (v: V) => void;
  hideLabel?: boolean;
  className?: string;
}) {
  const name = useId();
  return (
    <fieldset className={cn("min-w-0 space-y-1.5 border-0 p-0", className)}>
      <legend className={cn("p-0 text-[13px] font-medium text-text", hideLabel && "sr-only")}>{label}</legend>
      <div className="flex w-full rounded-lg bg-surface-muted p-0.5">
        {options.map((o) => (
          <label key={o.value} className="min-w-0 flex-1" title={o.title}>
            <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} className="peer sr-only" />
            <span
              className={cn(
                "flex h-8 cursor-pointer items-center justify-center truncate rounded-md px-2 text-[13px] text-muted transition-colors hover:text-text",
                "peer-checked:bg-surface peer-checked:font-medium peer-checked:text-text peer-checked:shadow-sm",
                "peer-focus-visible:outline-2 peer-focus-visible:outline-ring",
              )}
            >
              {o.label}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
