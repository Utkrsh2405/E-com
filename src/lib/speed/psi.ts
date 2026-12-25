/** Reads the parts of a PageSpeed Insights v5 response we show. Pure; returns null for anything unexpected. */
export type PsiResult = { performance: number | null; seo: number | null; metrics: { label: string; value: string }[] };

const AUDITS: [string, string][] = [
  ["first-contentful-paint", "First Contentful Paint"],
  ["largest-contentful-paint", "Largest Contentful Paint"],
  ["total-blocking-time", "Total Blocking Time"],
  ["cumulative-layout-shift", "Cumulative Layout Shift"],
  ["speed-index", "Speed Index"],
];

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});

export function parsePsi(json: unknown): PsiResult | null {
  const lh = obj(obj(json).lighthouseResult);
  const categories = obj(lh.categories);
  const audits = obj(lh.audits);
  const score = (key: string) => {
    const s = obj(categories[key]).score;
    return typeof s === "number" ? Math.round(s * 100) : null;
  };
  const metrics = AUDITS.flatMap(([id, label]) => {
    const v = obj(audits[id]).displayValue;
    return typeof v === "string" ? [{ label, value: v.slice(0, 40) }] : [];
  });
  const performance = score("performance");
  if (performance === null && !metrics.length) return null;
  return { performance, seo: score("seo"), metrics };
}
