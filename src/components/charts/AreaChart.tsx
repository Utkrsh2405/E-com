import { SeriesChart, type SeriesChartProps } from "./SeriesChart";

/** Filled time series with optional dashed comparison series. */
export function AreaChart(props: Omit<SeriesChartProps, "variant">) {
  return <SeriesChart {...props} variant="area" />;
}
