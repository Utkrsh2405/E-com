"use client";

import { useState, type KeyboardEvent } from "react";
import { ChartEmpty, ChartSkeleton, LiveAnnouncer, ToolbarButton, Tooltip, useElementWidth } from "./chart-core";
import { formatValue, type ValueKind } from "./format";
import { heatLevel } from "./scale";

export interface HeatLayer {
  id: string;
  label: string;
  /** values[row][col] */
  values: number[][];
  format: ValueKind;
}

/** Row x column intensity grid (e.g. weekday x hour) with switchable metrics, tooltip and arrow-key navigation. */
export function Heatmap({
  rows,
  cols,
  colLabels,
  layers,
  title,
  loading,
  emptyLabel,
  cellHeight = 26,
}: {
  rows: string[];
  cols: string[];
  /** Which column headers to print (index list); defaults to every 3rd. */
  colLabels?: number[];
  layers: HeatLayer[];
  title: string;
  loading?: boolean;
  emptyLabel?: string;
  cellHeight?: number;
}) {
  const [ref, width] = useElementWidth();
  const [layerId, setLayerId] = useState(layers[0]?.id);
  const [asTable, setAsTable] = useState(false);
  const [cell, setCell] = useState<[number, number] | null>(null);
  const [ptr, setPtr] = useState<{ x: number; y: number } | null>(null);

  const layer = layers.find((l) => l.id === layerId) ?? layers[0];
  if (loading) return <ChartSkeleton height={rows.length * cellHeight + 40} />;
  const max = layer ? Math.max(0, ...layer.values.flat()) : 0;
  if (!layer || max <= 0) return <ChartEmpty height={rows.length * cellHeight + 40}>{emptyLabel}</ChartEmpty>;

  const labelW = 40;
  const top = 20;
  const cw = Math.max(8, (width - labelW) / cols.length);
  const H = top + rows.length * cellHeight;
  const headers = colLabels ?? cols.map((_, i) => i).filter((i) => i % 3 === 0);

  const onKey = (e: KeyboardEvent) => {
    const [r, c] = cell ?? [0, 0];
    let nr = r;
    let nc = c;
    if (e.key === "ArrowRight") nc = Math.min(cols.length - 1, c + 1);
    else if (e.key === "ArrowLeft") nc = Math.max(0, c - 1);
    else if (e.key === "ArrowDown") nr = Math.min(rows.length - 1, r + 1);
    else if (e.key === "ArrowUp") nr = Math.max(0, r - 1);
    else if (e.key === "Escape") return setCell(null);
    else return;
    e.preventDefault();
    setCell([nr, nc]);
    setPtr(null);
  };

  const value = cell ? layer.values[cell[0]]?.[cell[1]] ?? 0 : 0;
  const text = cell ? `${rows[cell[0]]} ${cols[cell[1]]}: ${layer.label} ${formatValue(layer.format, value)}` : "";

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1.5" role="group" aria-label="Metric">
          {layers.length > 1 &&
            layers.map((l) => (
              <ToolbarButton key={l.id} pressed={l.id === layer.id} onClick={() => setLayerId(l.id)}>{l.label}</ToolbarButton>
            ))}
        </div>
        <ToolbarButton pressed={asTable} onClick={() => setAsTable((v) => !v)}>View as table</ToolbarButton>
      </div>
      {asTable ? (
        <div className="max-h-80 overflow-auto rounded-lg border border-border">
          <table className="w-full text-[12px]">
            <caption className="sr-only">{title} - {layer.label}</caption>
            <thead className="sticky top-0 bg-surface-muted text-muted">
              <tr>
                <th scope="col" className="px-2 py-1.5 text-left font-medium">Day</th>
                {cols.map((c) => <th key={c} scope="col" className="px-1.5 py-1.5 text-right font-medium">{c}</th>)}
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {rows.map((r, ri) => (
                <tr key={r} className="border-t border-border">
                  <th scope="row" className="px-2 py-1 text-left font-medium text-text">{r}</th>
                  {cols.map((c, ci) => <td key={c} className="px-1.5 py-1 text-right text-text">{formatValue(layer.format, layer.values[ri][ci])}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div ref={ref} className="relative w-full" style={{ height: H }}>
          {width > 0 && (
            <>
              <svg
                width={width}
                height={H}
                role="group"
                aria-label={`${title}. Use arrow keys to move between cells.`}
                tabIndex={0}
                onKeyDown={onKey}
                onFocus={() => cell === null && setCell([0, 0])}
                onBlur={() => {
                  setCell(null);
                  setPtr(null);
                }}
                onPointerLeave={() => {
                  setCell(null);
                  setPtr(null);
                }}
                className="block rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {headers.map((ci) => (
                  <text key={ci} x={labelW + ci * cw + cw / 2} y={12} textAnchor="middle" className="fill-muted text-[10px]">{cols[ci]}</text>
                ))}
                {rows.map((r, ri) => (
                  <g key={r}>
                    <text x={labelW - 8} y={top + ri * cellHeight + cellHeight / 2} textAnchor="end" dominantBaseline="middle" className="fill-muted text-[11px]">{r}</text>
                    {cols.map((c, ci) => {
                      const v = layer.values[ri][ci];
                      const lvl = heatLevel(v, max);
                      const isActive = cell?.[0] === ri && cell?.[1] === ci;
                      return (
                        <rect
                          key={c}
                          x={labelW + ci * cw + 1}
                          y={top + ri * cellHeight + 1}
                          width={Math.max(1, cw - 2)}
                          height={cellHeight - 2}
                          rx="3"
                          style={{ fill: lvl === 0 ? "var(--surface-muted)" : `color-mix(in srgb, var(--accent) ${Math.round(12 + lvl * 88)}%, var(--surface))` }}
                          stroke={isActive ? "var(--text)" : "none"}
                          strokeWidth="1.5"
                          onPointerMove={(e) => {
                            const b = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect();
                            setCell([ri, ci]);
                            setPtr({ x: e.clientX - b.left, y: e.clientY - b.top });
                          }}
                        />
                      );
                    })}
                  </g>
                ))}
              </svg>
              {cell && (
                <Tooltip
                  x={ptr ? ptr.x : labelW + cell[1] * cw + cw / 2}
                  y={ptr ? ptr.y : top + cell[0] * cellHeight + cellHeight / 2}
                  width={width}
                  title={`${rows[cell[0]]}, ${cols[cell[1]]}`}
                  rows={[{ color: "var(--accent)", label: layer.label, value: formatValue(layer.format, value) }]}
                />
              )}
            </>
          )}
        </div>
      )}
      <div className="flex items-center gap-2 text-[11px] text-muted" aria-hidden="true">
        <span>Less</span>
        {[0.1, 0.3, 0.5, 0.75, 1].map((l) => (
          <span key={l} className="h-3 w-6 rounded-sm" style={{ background: `color-mix(in srgb, var(--accent) ${Math.round(12 + l * 88)}%, var(--surface))` }} />
        ))}
        <span>More</span>
      </div>
      <LiveAnnouncer text={text} />
    </div>
  );
}
