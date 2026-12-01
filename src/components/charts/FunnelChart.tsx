import { formatInt, formatPercent } from "./format";
import { seriesColor } from "./scale";

/** Stepwise funnel; each bar is scaled to the first step, with conversion from the previous step. */
export function FunnelChart({
  steps,
  emptyLabel = "No data for this period",
}: {
  steps: { key: string; label: string; value: number }[];
  emptyLabel?: string;
}) {
  const top = steps[0]?.value ?? 0;
  if (steps.length === 0 || top <= 0) {
    return <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted">{emptyLabel}</p>;
  }
  return (
    <ol className="space-y-2">
      {steps.map((s, i) => {
        const prev = i > 0 ? steps[i - 1].value : null;
        return (
          <li key={s.key}>
            <div className="flex items-baseline justify-between text-[13px]">
              <span className="font-medium text-text">{s.label}</span>
              <span className="tabular-nums text-text">
                {formatInt(s.value)}
                {prev !== null && prev > 0 && <span className="ml-2 text-[12px] text-muted">{formatPercent(s.value / prev)} of previous</span>}
              </span>
            </div>
            <div className="mt-1 h-6 overflow-hidden rounded-md bg-surface-muted" aria-hidden="true">
              <div className="h-full rounded-md" style={{ width: `${Math.max(1.5, (s.value / top) * 100)}%`, background: seriesColor(i) }} />
            </div>
          </li>
        );
      })}
    </ol>
  );
}
