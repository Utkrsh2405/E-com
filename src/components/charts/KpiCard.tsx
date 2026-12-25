import type { ReactNode } from "react";
import { cn } from "@/components/ui/cn";
import { formatDelta, formatValue, type ValueKind } from "./format";
import { Sparkline } from "./Sparkline";

/**
 * Headline metric with period-over-period delta and sparkline.
 * `inverse` marks metrics where an increase is bad (refunds, cancellations).
 */
export function KpiCard({
  label,
  value,
  format,
  delta,
  inverse,
  compareLabel,
  spark,
  hint,
  className,
}: {
  label: string;
  value: number;
  format: ValueKind;
  /** Fractional change vs comparison period; null/undefined hides the delta chip. */
  delta?: number | null;
  inverse?: boolean;
  compareLabel?: string | null;
  spark?: readonly (number | null)[];
  hint?: ReactNode;
  className?: string;
}) {
  const good = delta === null || delta === undefined || delta === 0 ? null : inverse ? delta < 0 : delta > 0;
  const tone = good === null ? "text-muted" : good ? "text-success" : "text-danger";
  const arrow = delta === null || delta === undefined || delta === 0 ? "" : delta > 0 ? "▲" : "▼";
  // A trend that never moves is noise, so only a changing series is drawn.
  const moves = !!spark && new Set(spark.filter((v) => v !== null)).size > 1;
  return (
    <div className={cn("flex flex-col gap-1.5 rounded-xl border border-border bg-surface p-5 shadow-card", className)}>
      <div>
        <p className="text-[13px] font-medium text-muted">{label}</p>
        <p className="mt-1.5 text-[28px] font-semibold leading-9 tracking-tight text-text tabular-nums">{formatValue(format, value)}</p>
      </div>
      <div className="flex flex-1 flex-col justify-between gap-3">
        <div className="min-w-0 text-[13px]">
          {delta !== undefined && (
            <p className={cn("font-medium tabular-nums", tone)}>
              <span aria-hidden="true">{arrow} </span>
              {formatDelta(delta)}
              {good !== null && <span className="sr-only">{good ? " (improvement)" : " (decline)"}</span>}
            </p>
          )}
          {compareLabel && delta !== undefined && <p className="truncate text-muted">vs {compareLabel.toLowerCase()}</p>}
          {hint && <p className="text-muted">{hint}</p>}
        </div>
        {moves && <Sparkline values={spark} width={240} height={36} className="h-auto w-full" />}
      </div>
    </div>
  );
}
