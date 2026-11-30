import { z } from "zod";
import {
  GRANULARITIES,
  addDays,
  daysInclusive,
  effectiveGranularity,
  istStartOfDay,
  istYmd,
  minusYear,
  parseYmd,
  type Granularity,
} from "./time";

export const MAX_RANGE_DAYS = 400;
export const COMPARE_MODES = ["none", "previous", "year"] as const;
export type CompareMode = (typeof COMPARE_MODES)[number];
export const PRESETS = ["today", "yesterday", "7d", "30d", "90d", "mtd", "lastmonth", "custom"] as const;
export type Preset = (typeof PRESETS)[number];

const ymd = z.string().refine((s) => parseYmd(s) !== null, "Invalid date (YYYY-MM-DD)");

export const dashboardParamsSchema = z
  .object({
    from: ymd,
    to: ymd,
    compare: z.enum(COMPARE_MODES).default("none"),
    granularity: z.enum(["auto", ...GRANULARITIES]).default("auto"),
  })
  .superRefine((v, ctx) => {
    const a = parseYmd(v.from);
    const b = parseYmd(v.to);
    if (a === null || b === null) return;
    if (b < a) ctx.addIssue({ code: "custom", message: "End date is before start date", path: ["to"] });
    else if (daysInclusive(v.from, v.to) > MAX_RANGE_DAYS)
      ctx.addIssue({ code: "custom", message: `Range is limited to ${MAX_RANGE_DAYS} days`, path: ["to"] });
  });

export type DashboardParams = z.input<typeof dashboardParamsSchema>;

export interface Window {
  from: string;
  to: string;
  /** Inclusive start instant (IST midnight of `from`). */
  start: Date;
  /** Exclusive end instant (IST midnight after `to`). */
  end: Date;
  days: number;
}

export interface ReportContext {
  current: Window;
  compare: (Window & { mode: Exclude<CompareMode, "none"> }) | null;
  granularity: Granularity;
  compareMode: CompareMode;
  generatedAt: string;
}

export function makeWindow(from: string, to: string): Window {
  return {
    from,
    to,
    start: istStartOfDay(from),
    end: istStartOfDay(addDays(to, 1)),
    days: daysInclusive(from, to),
  };
}

/** The comparison window: immediately preceding equal-length period, or the same dates one year earlier. */
export function compareRange(from: string, to: string, mode: CompareMode): { from: string; to: string } | null {
  if (mode === "none") return null;
  if (mode === "year") return { from: minusYear(from), to: minusYear(to) };
  const n = daysInclusive(from, to);
  const pTo = addDays(from, -1);
  return { from: addDays(pTo, -(n - 1)), to: pTo };
}

export function presetRange(preset: Exclude<Preset, "custom">, today = istYmd()): { from: string; to: string } {
  switch (preset) {
    case "today":
      return { from: today, to: today };
    case "yesterday": {
      const y = addDays(today, -1);
      return { from: y, to: y };
    }
    case "7d":
      return { from: addDays(today, -6), to: today };
    case "30d":
      return { from: addDays(today, -29), to: today };
    case "90d":
      return { from: addDays(today, -89), to: today };
    case "mtd":
      return { from: `${today.slice(0, 8)}01`, to: today };
    case "lastmonth": {
      const firstThis = `${today.slice(0, 8)}01`;
      const lastPrev = addDays(firstThis, -1);
      return { from: `${lastPrev.slice(0, 8)}01`, to: lastPrev };
    }
  }
}

/** Which preset (if any) a from/to pair equals, for highlighting the picker. */
export function detectPreset(from: string, to: string, today = istYmd()): Preset {
  for (const p of PRESETS) {
    if (p === "custom") continue;
    const r = presetRange(p, today);
    if (r.from === from && r.to === to) return p;
  }
  return "custom";
}

export function buildContext(input: DashboardParams, now = new Date()): ReportContext {
  const p = dashboardParamsSchema.parse(input);
  const current = makeWindow(p.from, p.to);
  const cr = compareRange(p.from, p.to, p.compare);
  return {
    current,
    compare: cr && p.compare !== "none" ? { ...makeWindow(cr.from, cr.to), mode: p.compare } : null,
    granularity: effectiveGranularity(current.days, p.granularity),
    compareMode: p.compare,
    generatedAt: now.toISOString(),
  };
}

/** Safe parse for URL search params: invalid values fall back to the default (last 30 days). */
export function paramsFromSearch(
  sp: Record<string, string | string[] | undefined>,
  today = istYmd(),
): z.output<typeof dashboardParamsSchema> {
  const one = (k: string) => {
    const v = sp[k];
    return typeof v === "string" ? v.slice(0, 20) : Array.isArray(v) ? String(v[0] ?? "").slice(0, 20) : undefined;
  };
  const preset = one("range");
  let from = one("from");
  let to = one("to");
  if (preset && (PRESETS as readonly string[]).includes(preset) && preset !== "custom") {
    ({ from, to } = presetRange(preset as Exclude<Preset, "custom">, today));
  }
  const cand = { from: from ?? "", to: to ?? "", compare: one("compare") ?? "none", granularity: one("granularity") ?? "auto" };
  const parsed = dashboardParamsSchema.safeParse(cand);
  if (parsed.success) return parsed.data;
  const def = presetRange("30d", today);
  const compare = (COMPARE_MODES as readonly string[]).includes(cand.compare) ? cand.compare : "none";
  const gran = (["auto", ...GRANULARITIES] as string[]).includes(cand.granularity) ? cand.granularity : "auto";
  return { ...def, compare: compare as CompareMode, granularity: gran as "auto" | Granularity };
}

/** Fractional change (0.12 = +12%). null when the previous value is 0/absent (undefined growth). */
export function pctDelta(cur: number, prev: number | null | undefined): number | null {
  if (prev === null || prev === undefined || !Number.isFinite(prev) || prev === 0 || !Number.isFinite(cur)) return null;
  return (cur - prev) / Math.abs(prev);
}

/** Align a comparison series to the current one by bucket index (shorter side padded with null). */
export function alignByIndex<T>(currentLen: number, prev: readonly T[]): (T | null)[] {
  return Array.from({ length: currentLen }, (_, i) => (i < prev.length ? prev[i] : null));
}

/** Zero-fill a keyed map over the bucket list. */
export function fillBuckets(keys: string[], byKey: Map<string, number>): number[] {
  return keys.map((k) => byKey.get(k) ?? 0);
}
