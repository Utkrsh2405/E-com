import { SeriesChart, type SeriesChartProps } from "./SeriesChart";

/** Multi-series line chart with optional dashed comparison series. */
export function LineChart(props: Omit<SeriesChartProps, "variant">) {
  return <SeriesChart {...props} variant="line" />;
}
