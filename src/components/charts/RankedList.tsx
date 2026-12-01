import Link from "next/link";
import { formatPercent, formatValue, type ValueKind } from "./format";
import { colorFor } from "./scale";

export interface RankedItem {
  key: string;
  label: string;
  value: number;
  sublabel?: string;
  /** Secondary number shown muted on the right (e.g. units). */
  secondary?: string;
  href?: string;
  color?: string;
}

/** Ranked horizontal bars rendered as an ordered list (screen-reader friendly, no SVG). */
export function RankedList({
  items,
  format,
  emptyLabel = "No data for this period",
  showShare,
}: {
  items: RankedItem[];
  format: ValueKind;
  emptyLabel?: string;
  /** Show each row's share of the listed total. */
  showShare?: boolean;
}) {
  const max = Math.max(0, ...items.map((i) => i.value));
  const total = items.reduce((s, i) => s + i.value, 0);
  if (items.length === 0 || max <= 0) {
    return <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted">{emptyLabel}</p>;
  }
  return (
    <ol className="space-y-2.5">
      {items.map((it, idx) => {
        const label = it.href ? (
          <Link href={it.href} className="truncate font-medium text-text hover:underline">{it.label}</Link>
        ) : (
          <span className="truncate font-medium text-text">{it.label}</span>
        );
        return (
          <li key={it.key}>
            <div className="flex items-baseline justify-between gap-3 text-[13px]">
              <span className="flex min-w-0 items-baseline gap-2">
                <span className="w-4 shrink-0 text-right text-[11px] tabular-nums text-muted">{idx + 1}</span>
                {label}
                {it.sublabel && <span className="hidden truncate text-[12px] text-muted sm:inline">{it.sublabel}</span>}
              </span>
              <span className="flex shrink-0 items-baseline gap-2 tabular-nums">
                {it.secondary && <span className="text-[12px] text-muted">{it.secondary}</span>}
                <span className="font-medium text-text">{formatValue(format, it.value)}</span>
                {showShare && total > 0 && <span className="w-11 text-right text-[12px] text-muted">{formatPercent(it.value / total, 0)}</span>}
              </span>
            </div>
            <div className="ml-6 mt-1 h-1.5 overflow-hidden rounded-full bg-surface-muted" aria-hidden="true">
              <div className="h-full rounded-full" style={{ width: `${Math.max(2, (it.value / max) * 100)}%`, background: it.color ?? colorFor(it.key) }} />
            </div>
          </li>
        );
      })}
    </ol>
  );
}
