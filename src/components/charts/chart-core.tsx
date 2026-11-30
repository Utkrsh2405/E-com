"use client";

import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { cn } from "@/components/ui/cn";
import { formatValue, type ValueKind } from "./format";

export interface ChartCategory {
  key: string;
  label: string;
}

export interface ChartSeries {
  id: string;
  label: string;
  values: (number | null)[];
  color?: string;
  /** Comparison series are drawn dashed and lighter. */
  compare?: boolean;
  /** Per-point labels for the tooltip (e.g. the dates of the comparison period). */
  pointLabels?: (string | null)[];
}

/** Observe an element's content width. Returns 0 until measured (SSR / first paint). */
export function useElementWidth(): [(el: HTMLDivElement | null) => void, number] {
  // Callback ref: the observed element may mount later than the hook (after loading/empty states).
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    if (!el) return;
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const cw = entries[0]?.contentRect.width;
      if (cw !== undefined) setW(Math.floor(cw));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [el]);
  return [setEl, w];
}

const subscribeMotion = (cb: () => void) => {
  const m = window.matchMedia("(prefers-reduced-motion: reduce)");
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};
export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeMotion,
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => false,
  );
}

/** Animations are defined in CSS and only apply under `prefers-reduced-motion: no-preference`. */
export function ChartStyles() {
  return (
    <style>{`
@media (prefers-reduced-motion: no-preference) {
  .ch-draw { stroke-dasharray: 1; stroke-dashoffset: 1; animation: ch-draw .9s ease-out forwards; }
  .ch-fade { animation: ch-fade .7s ease-out both; }
  .ch-grow-y { transform-box: fill-box; transform-origin: bottom; animation: ch-grow-y .55s ease-out both; }
  .ch-grow-x { transform-box: fill-box; transform-origin: left; animation: ch-grow-x .55s ease-out both; }
  .ch-sweep { animation: ch-fade .5s ease-out both; }
}
@keyframes ch-draw { to { stroke-dashoffset: 0; } }
@keyframes ch-fade { from { opacity: 0; } to { opacity: 1; } }
@keyframes ch-grow-y { from { transform: scaleY(0); } to { transform: scaleY(1); } }
@keyframes ch-grow-x { from { transform: scaleX(0); } to { transform: scaleX(1); } }
`}</style>
  );
}

export function ChartSkeleton({ height = 240, className }: { height?: number; className?: string }) {
  return (
    <div
      role="status"
      aria-label="Loading chart"
      className={cn("w-full animate-pulse rounded-lg bg-surface-muted", className)}
      style={{ height }}
    />
  );
}

export function ChartEmpty({ height = 240, children }: { height?: number; children?: ReactNode }) {
  return (
    <div
      className="flex w-full items-center justify-center rounded-lg border border-dashed border-border text-sm text-muted"
      style={{ height }}
    >
      {children ?? "No data for this period"}
    </div>
  );
}

export interface LegendItem {
  id: string;
  label: string;
  color: string;
  dashed?: boolean;
  hidden?: boolean;
}

/** Legend whose entries toggle series visibility. */
export function Legend({ items, onToggle }: { items: LegendItem[]; onToggle?: (id: string) => void }) {
  if (items.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[12px]" aria-label="Legend">
      {items.map((it) => (
        <li key={it.id}>
          <button
            type="button"
            onClick={() => onToggle?.(it.id)}
            aria-pressed={!it.hidden}
            disabled={!onToggle}
            className={cn(
              "inline-flex items-center gap-1.5 rounded px-1 py-0.5 text-muted outline-none transition-opacity hover:text-text focus-visible:ring-2 focus-visible:ring-ring",
              it.hidden && "opacity-45 line-through",
            )}
          >
            <svg width="16" height="8" aria-hidden="true">
              <line x1="0" y1="4" x2="16" y2="4" stroke={it.color} strokeWidth="2.5" strokeDasharray={it.dashed ? "3 3" : undefined} />
            </svg>
            {it.label}
          </button>
        </li>
      ))}
    </ul>
  );
}

export function ToolbarButton({ pressed, onClick, children }: { pressed?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={pressed}
      className={cn(
        "rounded-md border border-border px-2 py-1 text-[12px] text-muted outline-none transition-colors hover:bg-surface-muted hover:text-text focus-visible:ring-2 focus-visible:ring-ring",
        pressed && "bg-surface-muted text-text",
      )}
    >
      {children}
    </button>
  );
}

/** Accessible tabular alternative to any chart. */
export function DataTable({
  caption,
  categories,
  series,
  format,
  categoryHeader = "Period",
}: {
  caption: string;
  categories: ChartCategory[];
  series: ChartSeries[];
  format: ValueKind;
  categoryHeader?: string;
}) {
  return (
    <div className="max-h-80 overflow-auto rounded-lg border border-border">
      <table className="w-full text-left text-[13px]">
        <caption className="sr-only">{caption}</caption>
        <thead className="sticky top-0 bg-surface-muted text-muted">
          <tr>
            <th scope="col" className="px-3 py-2 font-medium">{categoryHeader}</th>
            {series.map((s) => (
              <th key={s.id} scope="col" className="px-3 py-2 text-right font-medium">{s.label}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border tabular-nums">
          {categories.map((c, i) => (
            <tr key={c.key}>
              <th scope="row" className="px-3 py-1.5 font-normal text-text">{c.label}</th>
              {series.map((s) => {
                const v = s.values[i];
                return (
                  <td key={s.id} className="px-3 py-1.5 text-right text-text">
                    {v === null || v === undefined ? "-" : formatValue(format, v)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export interface TooltipRow {
  color: string;
  label: string;
  value: string;
  dashed?: boolean;
  note?: string | null;
}

/** Tooltip that follows the pointer inside a `relative` container and flips near the right edge. */
export function Tooltip({
  x,
  y,
  width,
  title,
  rows,
}: {
  x: number;
  y: number;
  width: number;
  title: string;
  rows: TooltipRow[];
}) {
  const flip = x > width * 0.6;
  return (
    <div
      role="presentation"
      className="pointer-events-none absolute z-10 min-w-36 max-w-64 rounded-lg border border-border bg-surface px-3 py-2 text-[12px] shadow-lg"
      style={{ left: x, top: Math.max(0, y), transform: `translate(${flip ? "calc(-100% - 14px)" : "14px"}, -50%)` }}
    >
      <p className="mb-1 font-medium text-text">{title}</p>
      <ul className="space-y-0.5">
        {rows.map((r, i) => (
          <li key={`${r.label}-${i}`} className="flex items-center justify-between gap-4">
            <span className="flex min-w-0 items-center gap-1.5 text-muted">
              <svg width="12" height="6" aria-hidden="true" className="shrink-0">
                <line x1="0" y1="3" x2="12" y2="3" stroke={r.color} strokeWidth="2.5" strokeDasharray={r.dashed ? "3 2" : undefined} />
              </svg>
              <span className="truncate">{r.label}{r.note ? ` (${r.note})` : ""}</span>
            </span>
            <span className="tabular-nums font-medium text-text">{r.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Visually hidden live region announcing the focused data point to screen readers. */
export function LiveAnnouncer({ text }: { text: string }) {
  return (
    <div className="sr-only" aria-live="polite" role="status">
      {text}
    </div>
  );
}
