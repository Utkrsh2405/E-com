"use client";

import { cn } from "@/components/ui";
import type { EditorMode } from "./mode";

/** Persistent Simple | Advanced switch shown in both modes. */
export function ModeSwitch({ mode, onMode }: { mode: EditorMode; onMode: (m: EditorMode) => void }) {
  return (
    <div className="flex rounded-lg bg-surface-muted p-0.5" role="group" aria-label="Editor mode" data-tour="mode">
      {(["simple", "advanced"] as const).map((m) => (
        <button
          key={m}
          type="button"
          aria-pressed={mode === m}
          onClick={() => onMode(m)}
          className={cn("h-8 rounded-md px-3 text-sm font-medium text-muted focus-visible:outline-2 focus-visible:outline-ring", mode === m && "bg-surface text-text shadow-sm")}
        >
          {m === "simple" ? "Simple" : "Advanced"}
        </button>
      ))}
    </div>
  );
}
