"use client";

import { useMemo, useState, type KeyboardEvent, type PointerEvent } from "react";
import {
  ChartEmpty,
  ChartSkeleton,
  ChartStyles,
  DataTable,
  Legend,
  LiveAnnouncer,
  ToolbarButton,
  Tooltip,
  useElementWidth,
  type ChartCategory,
  type ChartSeries,
} from "./chart-core";
import { formatAxis, formatValue, type ValueKind } from "./format";
import { labelIndices, linearScale, nearestIndex, niceTicks, seriesColor, stack } from "./scale";

export interface BarChartProps {
  categories: ChartCategory[];
  series: ChartSeries[];
  format: ValueKind;
  title: string;
  mode?: "grouped" | "stacked";
  orientation?: "vertical" | "horizontal";
  height?: number;
  loading?: boolean;
  emptyLabel?: string;
  categoryHeader?: string;
}

export function BarChart({
  categories,
  series,
  format,
  title,
  mode = "grouped",
  orientation = "vertical",
  height = 260,
  loading,
  emptyLabel,
  categoryHeader,
}: BarChartProps) {
  const [ref, width] = useElementWidth();
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [asTable, setAsTable] = useState(false);
  const [active, setActive] = useState<number | null>(null);
  const [ptr, setPtr] = useState<{ x: number; y: number } | null>(null);

  const horiz = orientation === "horizontal";
  const colored = useMemo(() => series.map((s, i) => ({ ...s, color: s.color ?? seriesColor(i) })), [series]);
  const visible = colored.filter((s) => !hidden.has(s.id));
  const n = categories.length;
  const k = Math.max(1, visible.length);

  const labelChars = Math.max(0, ...categories.map((c) => c.label.length));
  const M = horiz
    ? { top: 8, right: 16, bottom: 26, left: Math.min(160, Math.max(64, Math.round(labelChars * 6.4) + 14)) }
    : { top: 12, right: 12, bottom: 28, left: 54 };
  const rowH = mode === "grouped" ? 12 * k + 12 : 30;
  const H = horiz ? Math.max(height, M.top + M.bottom + n * rowH) : height;
  const plotW = Math.max(10, width - M.left - M.right);
  const plotH = Math.max(10, H - M.top - M.bottom);

  const stacked = useMemo(() => stack(visible.map((s) => s.values.map((v) => v ?? 0))), [visible]);
  const { ticks, max } = useMemo(() => {
    let hi = 0;
    if (mode === "stacked") for (const s of stacked) for (const [, up] of s) hi = Math.max(hi, up);
    else for (const s of visible) for (const v of s.values) if (v !== null) hi = Math.max(hi, v);
    const t = niceTicks(0, hi || 1, horiz ? 4 : 4);
    return { ticks: t.ticks, max: t.max };
  }, [visible, stacked, mode, horiz]);

  const vScale = horiz ? linearScale(0, max, M.left, M.left + plotW) : linearScale(0, max, M.top + plotH, M.top);
  const band = n > 0 ? (horiz ? plotH : plotW) / n : 0;
  const catPos = (i: number) => (horiz ? M.top : M.left) + band * i;
  const hasData = n > 0 && colored.some((s) => s.values.some((v) => v !== null && v > 0));

  const onMove = (e: PointerEvent<SVGRectElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - r.left + M.left;
    const py = e.clientY - r.top + M.top;
    setActive(horiz ? nearestIndex(py, M.top, M.top + plotH, n) : nearestIndex(px, M.left, M.left + plotW, n));
    setPtr({ x: px, y: py });
  };
  const onKey = (e: KeyboardEvent) => {
    if (n === 0) return;
    const cur = active ?? -1;
    let next: number | null = null;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") next = Math.min(n - 1, cur + 1);
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = Math.max(0, cur === -1 ? 0 : cur - 1);
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = n - 1;
    else if (e.key === "Escape") {
      setActive(null);
      setPtr(null);
      return;
    }
    if (next !== null) {
      e.preventDefault();
      setActive(next);
      setPtr(null);
    }
  };
  const toggle = (id: string) =>
    setHidden((h) => {
      const c = new Set(h);
      if (c.has(id)) c.delete(id);
      else if (visible.length > 1) c.add(id);
      return c;
    });

  if (loading) return <ChartSkeleton height={height} />;
  if (!hasData) return <ChartEmpty height={height}>{emptyLabel}</ChartEmpty>;

  const rows =
    active !== null && active < n
      ? [
          ...visible.map((s) => ({
            color: s.color,
            label: s.label,
            value: s.values[active] === null || s.values[active] === undefined ? "No data" : formatValue(format, s.values[active] as number),
          })),
          ...(mode === "stacked" && visible.length > 1
            ? [{ color: "var(--muted)", label: "Total", value: formatValue(format, visible.reduce((a, s) => a + (s.values[active] ?? 0), 0)) }]
            : []),
        ]
      : [];
  const activeLabel = active !== null && active < n ? categories[active].label : "";
  const inner = band * (horiz ? 0.7 : 0.72);
  const xLabels = horiz ? labelIndices(n, Math.max(2, Math.floor(plotH / 22))) : labelIndices(n, Math.max(2, Math.floor(plotW / 70)));

  return (
    <div className="space-y-2">
      <ChartStyles />
      <div className="flex flex-wrap items-center justify-between gap-2">
        {colored.length > 1 ? (
          <Legend items={colored.map((s) => ({ id: s.id, label: s.label, color: s.color, hidden: hidden.has(s.id) }))} onToggle={toggle} />
        ) : (
          <span />
        )}
        <ToolbarButton pressed={asTable} onClick={() => setAsTable((v) => !v)}>View as table</ToolbarButton>
      </div>

      {asTable ? (
        <DataTable caption={title} categories={categories} series={colored} format={format} categoryHeader={categoryHeader ?? "Category"} />
      ) : (
        <div ref={ref} className="relative w-full" style={{ height: H }}>
          {width > 0 && (
            <>
              <svg
                width={width}
                height={H}
                role="group"
                aria-label={`${title}. Use arrow keys to move between bars.`}
                tabIndex={0}
                onKeyDown={onKey}
                onFocus={() => active === null && n > 0 && setActive(0)}
                onBlur={() => {
                  setActive(null);
                  setPtr(null);
                }}
                className="block rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {ticks.map((t) => {
                  const p = vScale(t);
                  return (
                    <g key={t}>
                      {horiz ? (
                        <>
                          <line x1={p} x2={p} y1={M.top} y2={M.top + plotH} className="stroke-border" strokeDasharray={t === 0 ? undefined : "2 4"} />
                          <text x={p} y={H - 8} textAnchor="middle" className="fill-muted text-[11px] tabular-nums">{formatAxis(format, t)}</text>
                        </>
                      ) : (
                        <>
                          <line x1={M.left} x2={M.left + plotW} y1={p} y2={p} className="stroke-border" strokeDasharray={t === 0 ? undefined : "2 4"} />
                          <text x={M.left - 8} y={p} textAnchor="end" dominantBaseline="middle" className="fill-muted text-[11px] tabular-nums">{formatAxis(format, t)}</text>
                        </>
                      )}
                    </g>
                  );
                })}

                {active !== null && active < n && (
                  <rect
                    x={horiz ? M.left : catPos(active)}
                    y={horiz ? catPos(active) : M.top}
                    width={horiz ? plotW : band}
                    height={horiz ? band : plotH}
                    className="fill-surface-muted"
                    opacity="0.7"
                  />
                )}

                {xLabels.map((i) => (
                  <text
                    key={categories[i].key}
                    x={horiz ? M.left - 8 : catPos(i) + band / 2}
                    y={horiz ? catPos(i) + band / 2 : H - 8}
                    textAnchor={horiz ? "end" : "middle"}
                    dominantBaseline={horiz ? "middle" : undefined}
                    className="fill-muted text-[11px]"
                  >
                    {horiz && categories[i].label.length > 24 ? `${categories[i].label.slice(0, 23)}...` : categories[i].label}
                  </text>
                ))}

                {visible.map((s, j) =>
                  s.values.map((v, i) => {
                    const val = v ?? 0;
                    if (val <= 0) return null;
                    const start = catPos(i) + (band - inner) / 2;
                    let lo = 0;
                    let hi = val;
                    let off = 0;
                    let thick = inner;
                    if (mode === "stacked") {
                      [lo, hi] = stacked[j][i];
                    } else {
                      thick = inner / k;
                      off = thick * j;
                    }
                    const a = vScale(lo);
                    const b = vScale(hi);
                    const gap = thick > 6 ? 1 : 0;
                    return horiz ? (
                      <rect key={`${s.id}-${i}`} x={a} y={start + off} width={Math.max(0, b - a - (mode === "stacked" ? gap : 0))} height={Math.max(0, thick - gap)} rx="2" fill={s.color} className="ch-grow-x" opacity={active === null || active === i ? 1 : 0.55} />
                    ) : (
                      <rect key={`${s.id}-${i}`} x={start + off} y={b} width={Math.max(0, thick - gap)} height={Math.max(0, a - b - (mode === "stacked" ? gap : 0))} rx="2" fill={s.color} className="ch-grow-y" opacity={active === null || active === i ? 1 : 0.55} />
                    );
                  }),
                )}

                <rect
                  x={M.left}
                  y={M.top}
                  width={plotW}
                  height={plotH}
                  fill="transparent"
                  onPointerMove={onMove}
                  onPointerDown={onMove}
                  onPointerLeave={() => {
                    setActive(null);
                    setPtr(null);
                  }}
                />
              </svg>
              {active !== null && active < n && (
                <Tooltip
                  x={ptr ? ptr.x : horiz ? M.left + plotW / 2 : catPos(active) + band / 2}
                  y={ptr ? ptr.y : horiz ? catPos(active) + band / 2 : M.top + plotH / 2}
                  width={width}
                  title={activeLabel}
                  rows={rows}
                />
              )}
            </>
          )}
        </div>
      )}
      <LiveAnnouncer text={activeLabel ? `${activeLabel}: ${rows.map((r) => `${r.label} ${r.value}`).join(", ")}` : ""} />
    </div>
  );
}
