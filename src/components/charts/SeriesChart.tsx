"use client";

import { useId, useMemo, useState, type KeyboardEvent, type PointerEvent } from "react";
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
import { areaPath, bandPositions, labelIndices, linePath, linearScale, nearestIndex, niceTicks, seriesColor } from "./scale";

export interface SeriesChartProps {
  categories: ChartCategory[];
  series: ChartSeries[];
  format: ValueKind;
  /** Accessible name, also the table caption. */
  title: string;
  variant?: "area" | "line";
  height?: number;
  /** Initial curve mode; users can toggle. */
  smooth?: boolean;
  loading?: boolean;
  emptyLabel?: string;
  categoryHeader?: string;
}

const M = { top: 12, right: 14, bottom: 28, left: 54 };

export function SeriesChart({
  categories,
  series,
  format,
  title,
  variant = "area",
  height = 260,
  smooth: smoothInit = true,
  loading,
  emptyLabel,
  categoryHeader,
}: SeriesChartProps) {
  const [ref, width] = useElementWidth();
  const uid = useId();
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [smooth, setSmooth] = useState(smoothInit);
  const [asTable, setAsTable] = useState(false);
  const [active, setActive] = useState<number | null>(null);
  const [ptr, setPtr] = useState<{ x: number; y: number } | null>(null);

  const colored = useMemo(() => {
    // Comparison series inherit the colour of the primary series they follow (by order of appearance).
    let primaryIdx = -1;
    return series.map((s) => {
      if (!s.compare) primaryIdx++;
      const idx = s.compare ? Math.max(0, primaryIdx) : primaryIdx;
      return { ...s, color: s.color ?? seriesColor(idx) };
    });
  }, [series]);

  const visible = colored.filter((s) => !hidden.has(s.id));
  const n = categories.length;
  const hasData = n > 0 && colored.some((s) => s.values.some((v) => v !== null && v !== 0));

  const plotW = Math.max(10, width - M.left - M.right);
  const plotH = Math.max(10, height - M.top - M.bottom);

  const { ticks, yMax, yMin } = useMemo(() => {
    let lo = 0;
    let hi = 0;
    for (const s of visible) for (const v of s.values) {
        if (v === null) continue;
        lo = Math.min(lo, v);
        hi = Math.max(hi, v);
      }
    const t = niceTicks(lo, hi === 0 && lo === 0 ? 1 : hi, 4);
    return { ticks: t.ticks, yMax: t.max, yMin: t.min };
  }, [visible]);

  const y = linearScale(yMin, yMax, M.top + plotH, M.top);
  const { x } = bandPositions(n, M.left, M.left + plotW);
  const xLabels = labelIndices(n, Math.max(2, Math.floor(plotW / 78)));

  const onMove = (e: PointerEvent<SVGRectElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - r.left + M.left;
    setActive(nearestIndex(px, M.left, M.left + plotW, n));
    setPtr({ x: e.clientX - r.left + M.left, y: e.clientY - r.top + M.top });
  };
  const onKey = (e: KeyboardEvent) => {
    if (n === 0) return;
    const cur = active ?? -1;
    let next: number | null = null;
    if (e.key === "ArrowRight") next = Math.min(n - 1, cur + 1);
    else if (e.key === "ArrowLeft") next = Math.max(0, cur === -1 ? 0 : cur - 1);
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
      else if (visible.length > 1 || !visible.some((s) => s.id === id)) c.add(id);
      return c;
    });

  if (loading) return <ChartSkeleton height={height} />;
  if (!hasData) return <ChartEmpty height={height}>{emptyLabel}</ChartEmpty>;

  const rows = active !== null && active < n
    ? visible.map((s) => ({
        color: s.color,
        label: s.label,
        dashed: s.compare,
        value: s.values[active] === null || s.values[active] === undefined ? "No data" : formatValue(format, s.values[active] as number),
        note: s.compare ? s.pointLabels?.[active] ?? null : null,
      }))
    : [];
  const activeLabel = active !== null && active < n ? categories[active].label : "";
  const tipX = ptr ? ptr.x : active !== null ? x(active) : 0;
  const tipY = ptr ? ptr.y : M.top + plotH / 2;

  return (
    <div className="space-y-2">
      <ChartStyles />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Legend
          items={colored.map((s) => ({ id: s.id, label: s.label, color: s.color, dashed: s.compare, hidden: hidden.has(s.id) }))}
          onToggle={toggle}
        />
        <div className="flex items-center gap-1.5">
          {!asTable && <ToolbarButton pressed={smooth} onClick={() => setSmooth((v) => !v)}>{smooth ? "Smooth" : "Straight"}</ToolbarButton>}
          <ToolbarButton pressed={asTable} onClick={() => setAsTable((v) => !v)}>View as table</ToolbarButton>
        </div>
      </div>

      {asTable ? (
        <DataTable caption={title} categories={categories} series={colored} format={format} categoryHeader={categoryHeader} />
      ) : (
        <div ref={ref} className="relative w-full" style={{ height }}>
          {width > 0 && (
            <>
              <svg
                width={width}
                height={height}
                role="group"
                aria-label={`${title}. Use left and right arrow keys to move between data points.`}
                tabIndex={0}
                onKeyDown={onKey}
                onFocus={() => active === null && n > 0 && setActive(n - 1)}
                onBlur={() => {
                  setActive(null);
                  setPtr(null);
                }}
                className="block rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <defs>
                  {colored.map((s) => (
                    <linearGradient key={s.id} id={`${uid}-g-${s.id}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={s.color} stopOpacity="0.28" />
                      <stop offset="100%" stopColor={s.color} stopOpacity="0.02" />
                    </linearGradient>
                  ))}
                </defs>
                {ticks.map((t) => (
                  <g key={t}>
                    <line x1={M.left} x2={M.left + plotW} y1={y(t)} y2={y(t)} className="stroke-border" strokeWidth="1" strokeDasharray={t === 0 ? undefined : "2 4"} />
                    <text x={M.left - 8} y={y(t)} textAnchor="end" dominantBaseline="middle" className="fill-muted text-[11px] tabular-nums">
                      {formatAxis(format, t)}
                    </text>
                  </g>
                ))}
                {xLabels.map((i) => (
                  <text key={categories[i].key} x={x(i)} y={height - 8} textAnchor="middle" className="fill-muted text-[11px]">
                    {categories[i].label}
                  </text>
                ))}

                {visible.map((s) => {
                  const pts = s.values.map((v, i) => [x(i), v === null ? null : y(v)] as [number, number | null]);
                  const d = linePath(pts, smooth);
                  return (
                    <g key={s.id}>
                      {variant === "area" && !s.compare && <path d={areaPath(pts, y(Math.max(0, yMin)), smooth)} fill={`url(#${uid}-g-${s.id})`} className="ch-fade" />}
                      <path
                        d={d}
                        fill="none"
                        stroke={s.color}
                        strokeWidth={s.compare ? 1.75 : 2.25}
                        strokeDasharray={s.compare ? "5 4" : undefined}
                        strokeOpacity={s.compare ? 0.75 : 1}
                        strokeLinejoin="round"
                        strokeLinecap="round"
                        // pathLength + dasharray=1 animates the draw-in; dashed comparison lines skip it.
                        pathLength={s.compare ? undefined : 1}
                        className={s.compare ? undefined : "ch-draw"}
                      />
                      {n <= 45 &&
                        s.values.map((v, i) =>
                          v === null || (n > 1 && active !== i && n > 20) ? null : (
                            <circle key={i} cx={x(i)} cy={y(v)} r={active === i ? 4.5 : n === 1 ? 4 : 2.5} fill={active === i ? s.color : "var(--surface)"} stroke={s.color} strokeWidth="1.75" />
                          ),
                        )}
                    </g>
                  );
                })}

                {active !== null && active < n && (
                  <line x1={x(active)} x2={x(active)} y1={M.top} y2={M.top + plotH} className="stroke-border-strong" strokeWidth="1" />
                )}
                {active !== null && active >= n ? null : active !== null &&
                  visible.map((s) => {
                    const v = s.values[active];
                    return v === null || v === undefined ? null : <circle key={s.id} cx={x(active)} cy={y(v)} r="4.5" fill={s.color} stroke="var(--surface)" strokeWidth="1.5" />;
                  })}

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
              {active !== null && active < n && <Tooltip x={tipX} y={tipY} width={width} title={activeLabel} rows={rows} />}
            </>
          )}
        </div>
      )}
      <LiveAnnouncer text={activeLabel ? `${activeLabel}: ${rows.map((r) => `${r.label} ${r.value}`).join(", ")}` : ""} />
    </div>
  );
}
