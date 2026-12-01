"use client";

import { useMemo, useState } from "react";
import { ChartEmpty, ChartSkeleton, ChartStyles, LiveAnnouncer, ToolbarButton, DataTable } from "./chart-core";
import { formatPercent, formatValue, type ValueKind } from "./format";
import { colorFor } from "./scale";

export interface DonutItem {
  key: string;
  label: string;
  value: number;
  color?: string;
}

const R = 70;
const STROKE = 26;
const C = 2 * Math.PI * R;

/** Donut with a legend that doubles as the toggle list. Colours are deterministic per key. */
export function DonutChart({
  items,
  format = "int",
  title,
  centerLabel,
  centerValue,
  loading,
  emptyLabel,
}: {
  items: DonutItem[];
  format?: ValueKind;
  title: string;
  centerLabel?: string;
  /** Overrides the default total shown in the middle. */
  centerValue?: string;
  loading?: boolean;
  emptyLabel?: string;
}) {
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [active, setActive] = useState<string | null>(null);
  const [asTable, setAsTable] = useState(false);

  const colored = useMemo(() => items.map((it) => ({ ...it, color: it.color ?? colorFor(it.key) })), [items]);
  const live = colored.filter((i) => !hidden.has(i.key) && i.value > 0);
  const total = live.reduce((s, i) => s + i.value, 0);

  if (loading) return <ChartSkeleton height={200} />;
  if (colored.every((i) => i.value <= 0)) return <ChartEmpty height={200}>{emptyLabel}</ChartEmpty>;

  const arcs = live.map((i, idx) => ({
    ...i,
    frac: total > 0 ? i.value / total : 0,
    offset: total > 0 ? live.slice(0, idx).reduce((s, x) => s + x.value, 0) / total : 0,
  }));
  const focus = colored.find((i) => i.key === active);

  return (
    <div className="space-y-3">
      <ChartStyles />
      <div className="flex justify-end">
        <ToolbarButton pressed={asTable} onClick={() => setAsTable((v) => !v)}>View as table</ToolbarButton>
      </div>
      {asTable ? (
        <DataTable
          caption={title}
          categories={colored.map((i) => ({ key: i.key, label: i.label }))}
          series={[{ id: "v", label: "Value", values: colored.map((i) => i.value) }]}
          format={format}
          categoryHeader="Category"
        />
      ) : (
        <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-4">
          <div className="relative h-44 w-44 shrink-0">
            <svg viewBox="0 0 180 180" role="group" aria-label={title} className="h-full w-full -rotate-90">
              <circle cx="90" cy="90" r={R} fill="none" strokeWidth={STROKE} className="stroke-surface-muted" />
              {arcs.map((a) => (
                <circle
                  key={a.key}
                  cx="90"
                  cy="90"
                  r={R}
                  fill="none"
                  stroke={a.color}
                  strokeWidth={active === a.key ? STROKE + 5 : STROKE}
                  strokeDasharray={`${Math.max(0, a.frac * C - (arcs.length > 1 ? 1.5 : 0))} ${C}`}
                  strokeDashoffset={-a.offset * C}
                  opacity={active === null || active === a.key ? 1 : 0.45}
                  tabIndex={0}
                  role="img"
                  aria-label={`${a.label}: ${formatValue(format, a.value)}, ${formatPercent(a.frac)}`}
                  onPointerEnter={() => setActive(a.key)}
                  onPointerLeave={() => setActive(null)}
                  onFocus={() => setActive(a.key)}
                  onBlur={() => setActive(null)}
                  className="ch-sweep outline-none transition-[stroke-width,opacity] focus-visible:stroke-[34px]"
                />
              ))}
            </svg>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="max-w-24 truncate text-[11px] text-muted">{focus ? focus.label : (centerLabel ?? "Total")}</span>
              <span className="text-lg font-semibold tabular-nums text-text">
                {focus ? formatPercent(total > 0 && !hidden.has(focus.key) ? focus.value / total : 0) : (centerValue ?? formatValue(format === "inr" ? "inrCompact" : format, total))}
              </span>
            </div>
          </div>
          <ul className="min-w-40 flex-1 space-y-1 text-[13px]" aria-label="Legend">
            {colored.map((i) => {
              const off = hidden.has(i.key);
              return (
                <li key={i.key}>
                  <button
                    type="button"
                    aria-pressed={!off}
                    onClick={() =>
                      setHidden((h) => {
                        const c = new Set(h);
                        if (c.has(i.key)) c.delete(i.key);
                        else if (live.length > 1) c.add(i.key);
                        return c;
                      })
                    }
                    onPointerEnter={() => setActive(i.key)}
                    onPointerLeave={() => setActive(null)}
                    className={`flex w-full items-center gap-2 rounded px-1.5 py-1 text-left outline-none hover:bg-surface-muted focus-visible:ring-2 focus-visible:ring-ring ${off ? "opacity-45" : ""}`}
                  >
                    <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: i.color }} />
                    <span className={`min-w-0 flex-1 truncate text-text ${off ? "line-through" : ""}`}>{i.label}</span>
                    <span className="tabular-nums text-muted">{formatValue(format, i.value)}</span>
                    <span className="w-12 text-right tabular-nums text-muted">{off || total === 0 ? "-" : formatPercent(i.value / total)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      <LiveAnnouncer text={focus ? `${focus.label}: ${formatValue(format, focus.value)}` : ""} />
    </div>
  );
}
