import { formatPercent } from "./format";
import { heatLevel } from "./scale";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const cohortLabel = (k: string) => `${MONTHS[Number(k.slice(5, 7)) - 1] ?? k.slice(5, 7)} ${k.slice(0, 4)}`;

/** Retention matrix. Cells that cannot be observed yet are blank (not zero). */
export function CohortTable({
  cohorts,
  maxOffset,
  emptyLabel = "No repeat-purchase data yet",
}: {
  cohorts: { key: string; size: number; retention: (number | null)[] }[];
  maxOffset: number;
  emptyLabel?: string;
}) {
  if (cohorts.length === 0) {
    return <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted">{emptyLabel}</p>;
  }
  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full min-w-[560px] border-collapse text-[12px]">
        <caption className="sr-only">Customer retention by first-order month. Percent of the cohort who ordered again in each following month.</caption>
        <thead className="bg-surface-muted text-muted">
          <tr>
            <th scope="col" className="px-3 py-2 text-left font-medium">Cohort</th>
            <th scope="col" className="px-2 py-2 text-right font-medium">Customers</th>
            {Array.from({ length: maxOffset + 1 }, (_, i) => (
              <th key={i} scope="col" className="px-1 py-2 text-center font-medium">M{i}</th>
            ))}
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {cohorts.map((c) => (
            <tr key={c.key} className="border-t border-border">
              <th scope="row" className="whitespace-nowrap px-3 py-1.5 text-left font-medium text-text">{cohortLabel(c.key)}</th>
              <td className="px-2 py-1.5 text-right text-text">{c.size}</td>
              {c.retention.map((r, i) => (
                <td
                  key={i}
                  className="px-1 py-1 text-center"
                  style={r === null ? undefined : { background: `color-mix(in srgb, var(--accent) ${Math.round(8 + heatLevel(r, 1) * 80)}%, var(--surface))` }}
                >
                  {r === null ? <span className="text-muted/50">&middot;</span> : <span className={r > 0.55 ? "font-medium text-accent-foreground" : "text-text"}>{formatPercent(r, 0)}</span>}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
