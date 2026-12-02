import type { ReportDefinition } from "@/lib/reports/schema";

/** Same URL format the reports page and exports use. Pure, safe for client components. */
export function defToQuery(d: ReportDefinition, extra?: Record<string, string>): string {
  const p = new URLSearchParams();
  if (d.preset) p.set("preset", String(d.preset));
  p.set("from", d.dateRange.from);
  p.set("to", d.dateRange.to);
  d.metrics.forEach((m) => p.append("metrics", m));
  d.dimensions.forEach((m) => p.append("dimensions", m));
  if (d.filters.excludeCancelled) p.set("excludeCancelled", "on");
  if (d.filters.paymentMethods.length) p.set("paymentMethods", d.filters.paymentMethods.join(","));
  if (d.filters.collectionSlugs.length) p.set("collectionSlugs", d.filters.collectionSlugs.join(","));
  if (d.filters.utmSources.length) p.set("utmSources", d.filters.utmSources.join(","));
  p.set("limit", String(d.limit));
  if (d.chart) p.set("chart", d.chart);
  for (const [k, v] of Object.entries(extra ?? {})) p.set(k, v);
  return p.toString();
}

export interface SlimPreset {
  id: string;
  name: string;
  description: string;
  icon: string;
  metrics: string[];
  dimensions: string[];
}

/** Presets that share the most metrics/dimensions with a definition (local scoring, no AI call). */
export function rankPresets(presets: SlimPreset[], metrics: string[], dimensions: string[], skipId?: string, take = 4): SlimPreset[] {
  const m = new Set(metrics);
  const d = new Set(dimensions);
  return presets
    .filter((p) => p.id !== skipId)
    .map((p) => ({ p, s: p.metrics.filter((x) => m.has(x)).length + p.dimensions.filter((x) => d.has(x)).length * 2 }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .slice(0, take)
    .map((x) => x.p);
}
