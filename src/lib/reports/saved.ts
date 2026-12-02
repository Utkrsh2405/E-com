import type { ReportDefinition } from "./schema";

// SavedReport columns: filters (Json) holds everything except metrics/dimensions:
//   { dateRange: {from,to}, preset: number|null, filters: {...}, limit: number }

export interface SavedRow {
  id: string;
  name: string;
  filters: unknown;
  metrics: unknown;
  dimensions: unknown;
  schedule: string | null;
  createdAt: Date;
}

export function definitionToSaved(def: ReportDefinition) {
  return {
    filters: { dateRange: def.dateRange, preset: def.preset ?? null, filters: def.filters, limit: def.limit, chart: def.chart ?? "auto" },
    metrics: def.metrics,
    dimensions: def.dimensions,
  };
}

/** Turns a stored row back into raw definition input (to be validated by parseDefinition). Rolling presets are re-resolved. */
export function savedToDefinitionInput(
  row: Pick<SavedRow, "filters" | "metrics" | "dimensions">,
  lastDays: (n: number) => { from: string; to: string },
): unknown {
  const f = (row.filters && typeof row.filters === "object" ? row.filters : {}) as Record<string, unknown>;
  const preset = typeof f.preset === "number" ? f.preset : null;
  const stored = f.dateRange as { from?: string; to?: string } | undefined;
  return {
    dateRange: preset ? lastDays(preset) : { from: stored?.from, to: stored?.to },
    metrics: row.metrics,
    dimensions: row.dimensions,
    filters: f.filters ?? undefined,
    limit: f.limit ?? undefined,
    chart: typeof f.chart === "string" ? f.chart : undefined,
    preset,
  };
}
