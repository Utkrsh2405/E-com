/** Web Vitals thresholds (web.dev) and plain-English copy. Pure. */
export const VITAL_NAMES = ["LCP", "INP", "CLS", "FCP", "TTFB"] as const;
export type VitalName = (typeof VITAL_NAMES)[number];
export type Rating = "good" | "needs-work" | "poor";

export const VITALS: Record<VitalName, { label: string; good: number; poor: number; help: string }> = {
  LCP: { label: "Largest Contentful Paint", good: 2500, poor: 4000, help: "How long until the main image or text shows. Shrink hero images if this is slow." },
  INP: { label: "Interaction to Next Paint", good: 200, poor: 500, help: "How quickly the page reacts to taps and clicks. Heavy scripts and tracking pixels slow it down." },
  CLS: { label: "Cumulative Layout Shift", good: 0.1, poor: 0.25, help: "How much the page jumps while loading. Set image sizes and avoid late banners." },
  FCP: { label: "First Contentful Paint", good: 1800, poor: 3000, help: "How long until anything appears on screen." },
  TTFB: { label: "Time to First Byte", good: 800, poor: 1800, help: "How long the server takes to start answering. Affected by hosting region and database." },
};

/** "good" up to and including the good limit, "poor" above the poor limit. */
export function rateVital(name: VitalName, value: number): Rating {
  const t = VITALS[name];
  return value <= t.good ? "good" : value <= t.poor ? "needs-work" : "poor";
}

export function formatMs(ms: number): string {
  return ms >= 1000 ? `${(ms / 1000).toFixed(2)} s` : `${Math.round(ms)} ms`;
}

export function formatVital(name: VitalName, value: number): string {
  return name === "CLS" ? value.toFixed(3) : formatMs(value);
}

export const RANGES = { "24h": 24, "7d": 24 * 7, "30d": 24 * 30 } as const;
export type RangeKey = keyof typeof RANGES;
export const parseRange = (v: unknown): RangeKey => (v === "24h" || v === "30d" ? v : "7d");
