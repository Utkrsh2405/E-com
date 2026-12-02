import { z } from "zod";
import {
  CHART_TYPES,
  isChartType,
  type ChartType,
  DEFAULT_LIMIT,
  MAX_DIMENSIONS,
  MAX_LIMIT,
  RANGE_PRESETS,
  dateRangeError,
  dimensionError,
  lastDaysRange,
  metricError,
  type DimensionId,
  type MetricId,
} from "./catalog";

const slug = z.string().trim().min(1).max(128).regex(/^[A-Za-z0-9_-]+$/, "Invalid collection slug");
const shortText = (max: number) => z.string().trim().min(1).max(max);

export const filtersSchema = z.object({
  excludeCancelled: z.boolean().default(true),
  paymentMethods: z.array(shortText(32)).max(20).default([]),
  collectionSlugs: z.array(slug).max(50).default([]),
  utmSources: z.array(shortText(100)).max(50).default([]),
});

export const definitionSchema = z
  .object({
    dateRange: z.object({ from: z.string(), to: z.string() }),
    metrics: z.array(z.string()).min(1, "Pick at least one metric").max(8),
    dimensions: z.array(z.string()).max(MAX_DIMENSIONS, `At most ${MAX_DIMENSIONS} dimensions`).default([]),
    filters: filtersSchema.default({ excludeCancelled: true, paymentMethods: [], collectionSlugs: [], utmSources: [] }),
    limit: z.number().int().min(1).max(MAX_LIMIT).default(DEFAULT_LIMIT),
    chart: z.enum(CHART_TYPES).optional(),
    /** Optional rolling window (days). When set, dateRange is recomputed relative to today on load. */
    preset: z
      .number()
      .int()
      .refine((n) => (RANGE_PRESETS as readonly number[]).includes(n))
      .nullable()
      .optional(),
  })
  .superRefine((d, ctx) => {
    const rangeErr = dateRangeError(d.dateRange.from, d.dateRange.to);
    if (rangeErr) ctx.addIssue({ code: "custom", path: ["dateRange"], message: rangeErr });
    const seenM = new Set<string>();
    d.metrics.forEach((m, i) => {
      const e = metricError(m);
      if (e) ctx.addIssue({ code: "custom", path: ["metrics", i], message: e });
      if (seenM.has(m)) ctx.addIssue({ code: "custom", path: ["metrics", i], message: "Duplicate metric" });
      seenM.add(m);
    });
    const seenD = new Set<string>();
    d.dimensions.forEach((m, i) => {
      const e = dimensionError(m);
      if (e) ctx.addIssue({ code: "custom", path: ["dimensions", i], message: e });
      if (seenD.has(m)) ctx.addIssue({ code: "custom", path: ["dimensions", i], message: "Duplicate dimension" });
      seenD.add(m);
    });
  });

export interface ReportDefinition {
  dateRange: { from: string; to: string };
  metrics: MetricId[];
  dimensions: DimensionId[];
  filters: z.infer<typeof filtersSchema>;
  limit: number;
  chart?: ChartType;
  preset?: number | null;
}

export type ParseResult = { ok: true; value: ReportDefinition } | { ok: false; error: string };

/** Validates untrusted input (JSON body, saved row, parsed form) into a ReportDefinition. */
export function parseDefinition(input: unknown): ParseResult {
  const r = definitionSchema.safeParse(input);
  if (!r.success) {
    const msg = r.error.issues
      .map((i) => `${i.path.join(".") || "definition"}: ${i.message}`)
      .slice(0, 4)
      .join("; ");
    return { ok: false, error: msg };
  }
  return { ok: true, value: r.data as ReportDefinition };
}

interface ParamSource {
  get(k: string): FormDataEntryValue | string | null;
  getAll(k: string): FormDataEntryValue[] | string[];
}

const str = (v: unknown) => (typeof v === "string" ? v : "");
const strs = (a: unknown[]) => a.filter((x): x is string => typeof x === "string");
const csv = (v: string) =>
  v
    .split(/[,\n]/)
    .map((s) => s.trim())
    .filter(Boolean);

/** Builds a definition from FormData / URLSearchParams (builder form fields). */
export function definitionFromParams(src: ParamSource): ParseResult {
  const presetRaw = Number(str(src.get("preset")));
  const preset = (RANGE_PRESETS as readonly number[]).includes(presetRaw) ? presetRaw : null;
  let from = str(src.get("from"));
  let to = str(src.get("to"));
  if (preset) ({ from, to } = lastDaysRange(preset));
  const exc = str(src.get("excludeCancelled"));
  return parseDefinition({
    dateRange: { from, to },
    metrics: strs(src.getAll("metrics")),
    dimensions: strs(src.getAll("dimensions")),
    filters: {
      excludeCancelled: exc === "on" || exc === "1",
      paymentMethods: csv(str(src.get("paymentMethods"))),
      collectionSlugs: csv(str(src.get("collectionSlugs"))),
      utmSources: csv(str(src.get("utmSources"))),
    },
    limit: Number(str(src.get("limit")) || DEFAULT_LIMIT),
    chart: isChartType(str(src.get("chart"))) ? str(src.get("chart")) : undefined,
    preset,
  });
}

export const reportNameSchema = z.string().trim().min(1, "Name is required").max(100);
// Free-form schedule note (e.g. "weekly", "0 8 * * 1"). Stored only; no runner exists yet.
export const scheduleSchema = z
  .string()
  .trim()
  .max(64)
  .regex(/^[\w *\/,:@-]*$/, "Invalid schedule text");
export const reportIdSchema = z.string().trim().min(1).max(64);
