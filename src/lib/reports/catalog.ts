// Pure whitelist catalog for the custom report builder. No DB / framework imports so it can be unit-tested.
// SQL fragments live in run.ts, keyed by the ids defined here.

export const MAX_RANGE_DAYS = 400;
export const MAX_DIMENSIONS = 2;
export const MAX_LIMIT = 1000;
export const DEFAULT_LIMIT = 100;

export type ValueFormat = "money" | "int" | "text" | "date";

export interface MetricDef {
  label: string;
  description: string;
  format: ValueFormat;
  available: boolean;
  /** Shown in the UI when !available. */
  unavailableReason?: string;
}

export interface DimensionDef {
  label: string;
  description: string;
}

const NEEDS_WAREHOUSE = "unavailable - needs analytics warehouse / ad spend source";

export const METRICS = {
  gross_sales: {
    label: "Gross sales",
    description: "Sum of line items (price x quantity) in INR. Excludes shipping and tax.",
    format: "money",
    available: true,
  },
  net_sales: {
    label: "Net sales",
    description: "Gross sales minus refunded orders' line items.",
    format: "money",
    available: true,
  },
  orders: {
    label: "Orders",
    description: "Distinct orders (an order with several SKUs counts once per group).",
    format: "int",
    available: true,
  },
  units: { label: "Units", description: "Total quantity sold.", format: "int", available: true },
  aov: {
    label: "Average order value",
    description: "Gross sales divided by distinct orders in the group.",
    format: "money",
    available: true,
  },
  refunds: {
    label: "Refunds",
    description:
      "Line-item value of orders with status REFUNDED (full refunds only; partial refunds are not stored per item).",
    format: "money",
    available: true,
  },
  sessions: {
    label: "Sessions",
    description: "Site sessions.",
    format: "int",
    available: false,
    unavailableReason: `Sessions ${NEEDS_WAREHOUSE}. Only the live analytics store has them, not history.`,
  },
  conversion_rate: {
    label: "Conversion rate",
    description: "Orders / sessions.",
    format: "text",
    available: false,
    unavailableReason: `Conversion rate ${NEEDS_WAREHOUSE} (needs historical sessions).`,
  },
  roas: {
    label: "ROAS",
    description: "Revenue / ad spend.",
    format: "text",
    available: false,
    unavailableReason: `ROAS ${NEEDS_WAREHOUSE} (ad spend is not stored).`,
  },
} as const satisfies Record<string, MetricDef>;

export const DIMENSIONS = {
  date: { label: "Date (day, UTC)", description: "Order creation day." },
  collection: {
    label: "Collection",
    description: "Collection slug. A product in several collections is counted in each (rows can overlap).",
  },
  sku: { label: "SKU", description: "Variant SKU." },
  utm_source: { label: "UTM source", description: "From Order.utm; '(none)' when absent." },
  utm_campaign: { label: "UTM campaign", description: "From Order.utm; '(none)' when absent." },
  state: { label: "Shipping state", description: "From Order.shippingAddress; '(none)' when absent." },
  payment_method: { label: "Payment method", description: "Order payment method." },
} as const satisfies Record<string, DimensionDef>;

export type MetricId = keyof typeof METRICS;
export type DimensionId = keyof typeof DIMENSIONS;

export const METRIC_IDS = Object.keys(METRICS) as MetricId[];
export const AVAILABLE_METRIC_IDS = METRIC_IDS.filter((m) => METRICS[m].available);
export const DIMENSION_IDS = Object.keys(DIMENSIONS) as DimensionId[];

// Own-property checks so "__proto__"/"constructor" never pass.
export const isMetricId = (s: unknown): s is MetricId =>
  typeof s === "string" && Object.prototype.hasOwnProperty.call(METRICS, s);
export const isDimensionId = (s: unknown): s is DimensionId =>
  typeof s === "string" && Object.prototype.hasOwnProperty.call(DIMENSIONS, s);

/** Returns an error message, or null when the metric is known and computable. */
export function metricError(id: unknown): string | null {
  if (!isMetricId(id)) return `Unknown metric "${String(id).slice(0, 40)}"`;
  const m: MetricDef = METRICS[id];
  return m.available ? null : (m.unavailableReason ?? "Metric unavailable");
}

export function dimensionError(id: unknown): string | null {
  return isDimensionId(id) ? null : `Unknown dimension "${String(id).slice(0, 40)}"`;
}

const DAY_MS = 86_400_000;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Parses YYYY-MM-DD as a UTC midnight; null if malformed or not a real date. */
export function parseIsoDate(s: unknown): Date | null {
  if (typeof s !== "string" || !ISO_DATE.test(s)) return null;
  const d = new Date(`${s}T00:00:00.000Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s ? null : d;
}

/** Validates an inclusive from..to range. Returns an error message or null. */
export function dateRangeError(from: unknown, to: unknown): string | null {
  const f = parseIsoDate(from);
  const t = parseIsoDate(to);
  if (!f || !t) return "Dates must be real calendar dates in YYYY-MM-DD format";
  if (f > t) return "'From' must not be after 'To'";
  const days = Math.round((t.getTime() - f.getTime()) / DAY_MS) + 1;
  if (days > MAX_RANGE_DAYS) return `Date range is ${days} days; the maximum is ${MAX_RANGE_DAYS}`;
  return null;
}

/** Inclusive "last N days" ending today (UTC). */
export function lastDaysRange(n: number, now = new Date()): { from: string; to: string } {
  const to = now.toISOString().slice(0, 10);
  const from = new Date(now.getTime() - (Math.max(1, n) - 1) * DAY_MS).toISOString().slice(0, 10);
  return { from, to };
}

export const RANGE_PRESETS = [7, 30, 90, 365] as const;
