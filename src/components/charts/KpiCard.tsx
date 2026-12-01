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
  return (
    <div className={cn("flex flex-col justify-between gap-3 rounded-xl border border-border bg-surface p-5", className)}>
      <div>
        <p className="text-[13px] text-muted">{label}</p>
        <p className="mt-1.5 text-2xl font-semibold tracking-tight text-text tabular-nums">{formatValue(format, value)}</p>
      </div>
      <div className="flex items-end justify-between gap-2">
        <div className="min-w-0 text-[12px]">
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
        {spark && spark.length > 1 && <Sparkline values={spark} color={good === false ? "var(--danger)" : "var(--accent)"} />}
      </div>
    </div>
  );
}
