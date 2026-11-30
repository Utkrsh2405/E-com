import type { ChartCategory, ChartSeries } from "@/components/charts/chart-core";
import type { SeriesPoint, TimeseriesData } from "@/lib/reporting/series";

export const categoriesOf = (d: TimeseriesData): ChartCategory[] => d.current.map((p) => ({ key: p.key, label: p.label }));

/** Current series plus an aligned dashed comparison series when comparison is on. */
export function seriesOf(d: TimeseriesData, id: string, label: string, pick: (p: SeriesPoint) => number): ChartSeries[] {
  const out: ChartSeries[] = [{ id, label, values: d.current.map(pick) }];
  if (d.compare) {
    out.push({
      id: `${id}-prev`,
      label: `${label} (${(d.compareLabel ?? "previous").toLowerCase()})`,
      compare: true,
      values: d.compare.map((p) => (p ? pick(p) : null)),
      pointLabels: d.compare.map((p) => p?.label ?? null),
    });
  }
  return out;
}
