"use client";

import type { KeyboardEvent, MouseEvent } from "react";
import { cn } from "@/components/ui";
import { Ico } from "@/components/admin/page-editor/icons";
import { baseName } from "./language";

export function Tabs({
  paths,
  active,
  dirty,
  onSelect,
  onClose,
}: {
  paths: string[];
  active: string | null;
  dirty: ReadonlySet<string>;
  onSelect: (p: string) => void;
  onClose: (p: string) => void;
}) {
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = active ? paths.indexOf(active) : -1;
    if (e.key === "ArrowRight" && paths[i + 1]) onSelect(paths[i + 1]);
    else if (e.key === "ArrowLeft" && paths[i - 1]) onSelect(paths[i - 1]);
    else return;
    e.preventDefault();
  };
  const aux = (e: MouseEvent, p: string) => {
    if (e.button === 1) {
      e.preventDefault();
      onClose(p);
    }
  };
  return (
    <div role="tablist" aria-label="Open files" onKeyDown={onKey} className="flex min-w-0 flex-1 overflow-x-auto">
      {paths.map((p) => {
        const sel = p === active;
        const isDirty = dirty.has(p);
        return (
          <div
            key={p}
            className={cn(
              "group flex shrink-0 items-center border-r border-border text-[13px]",
              sel ? "bg-surface text-text" : "bg-surface-muted text-muted hover:text-text",
            )}
            onMouseDown={(e) => e.button === 1 && e.preventDefault()}
            onAuxClick={(e) => aux(e, p)}
          >
            <button
              type="button"
              role="tab"
              id={`fe-tab-${encodeURIComponent(p)}`}
              aria-selected={sel}
              aria-controls="fe-editor-panel"
              tabIndex={sel ? 0 : -1}
              title={p}
              onClick={() => onSelect(p)}
              className="flex max-w-[14rem] items-center gap-1.5 py-2 pl-3 pr-1 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
            >
              <span className="truncate">{baseName(p)}</span>
              {isDirty && <span className="h-2 w-2 shrink-0 rounded-full bg-warning" role="img" aria-label="Unsaved changes" />}
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label={`Close ${baseName(p)}`}
              onClick={() => onClose(p)}
              className="mr-1 rounded p-1 opacity-60 hover:bg-border hover:opacity-100 group-hover:opacity-100"
            >
              <Ico name="x" className="h-3 w-3" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
