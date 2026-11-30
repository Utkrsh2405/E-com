"use client";

import { useMemo } from "react";
import { cn } from "@/components/ui";
import { collapseContext, diffLines, diffStats } from "./diff";

export function useDiff(oldText: string, newText: string) {
  return useMemo(() => {
    const rows = diffLines(oldText, newText);
    return { rows, stats: diffStats(rows) };
  }, [oldText, newText]);
}

export function DiffStats({ add, del }: { add: number; del: number }) {
  return (
    <span className="font-mono text-xs">
      <span className="text-success">+{add}</span> <span className="text-danger">-{del}</span>
    </span>
  );
}

/** Unified line diff with collapsed unchanged regions. */
export function DiffView({ oldText, newText, className }: { oldText: string; newText: string; className?: string }) {
  const { rows, stats } = useDiff(oldText, newText);
  const items = useMemo(() => collapseContext(rows, 3), [rows]);
  if (stats.add === 0 && stats.del === 0) return <p className="p-3 text-sm text-muted">No differences.</p>;
  return (
    <div className={cn("overflow-auto font-mono text-xs leading-5", className)} role="table" aria-label="Line differences">
      {items.map((it, i) =>
        it.type === "gap" ? (
          <div key={i} role="row" className="bg-surface-muted px-3 py-0.5 text-muted">
            {it.count} unchanged line{it.count === 1 ? "" : "s"}
          </div>
        ) : (
          <div
            key={i}
            role="row"
            className={cn("flex whitespace-pre", it.type === "add" && "bg-success-soft text-success", it.type === "del" && "bg-danger-soft text-danger")}
          >
            <span className="w-10 shrink-0 select-none pr-2 text-right opacity-60">{it.oldNo ?? ""}</span>
            <span className="w-10 shrink-0 select-none pr-2 text-right opacity-60">{it.newNo ?? ""}</span>
            <span className="w-4 shrink-0 select-none" aria-hidden="true">
              {it.type === "add" ? "+" : it.type === "del" ? "-" : ""}
            </span>
            <span className="min-w-0 pr-3">
              {it.type === "add" && <span className="sr-only">Added: </span>}
              {it.type === "del" && <span className="sr-only">Removed: </span>}
              {it.text || " "}
            </span>
          </div>
        ),
      )}
    </div>
  );
}
