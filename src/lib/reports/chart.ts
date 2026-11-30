import { escapeHtml, formatValue } from "./format";
import type { ReportResult } from "./run";

// Dependency-free SVG chart. Returns a self-contained SVG string (all text is escaped) or null when
// the result has no dimension to plot. Line chart for a single date dimension, horizontal bars otherwise.

const W = 720;
const COLOR = "#4f46e5";
const MAX_BARS = 20;

export function buildChartSvg(result: ReportResult, metricKey: string): string | null {
  const dims = result.columns.filter((c) => c.kind === "dimension");
  const metric = result.columns.find((c) => c.key === metricKey && c.kind === "metric");
  if (!dims.length || !metric || !result.rows.length) return null;

  const points = result.rows.map((r) => ({
    label: dims.map((d) => String(r[d.key])).join(" / "),
    value: Number(r[metric.key]) || 0,
  }));
  const max = Math.max(...points.map((p) => p.value), 1);
  const title = `${metric.label} by ${dims.map((d) => d.label).join(" / ")}`;
  const isLine = dims.length === 1 && dims[0].key === "date" && points.length > 1;

  if (isLine) {
    const H = 260;
    const pad = { l: 70, r: 16, t: 16, b: 36 };
    const iw = W - pad.l - pad.r;
    const ih = H - pad.t - pad.b;
    const x = (i: number) => pad.l + (points.length === 1 ? iw / 2 : (i / (points.length - 1)) * iw);
    const y = (v: number) => pad.t + ih - (v / max) * ih;
    const path = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ");
    const step = Math.max(1, Math.ceil(points.length / 8));
    const xl = points
      .map((p, i) =>
        i % step === 0
          ? `<text x="${x(i).toFixed(1)}" y="${H - 14}" text-anchor="middle" font-size="10" fill="#666">${escapeHtml(p.label.slice(5))}</text>`
          : "",
      )
      .join("");
    const grid = [0, 0.5, 1]
      .map(
        (f) =>
          `<line x1="${pad.l}" x2="${W - pad.r}" y1="${y(max * f).toFixed(1)}" y2="${y(max * f).toFixed(1)}" stroke="#ddd"/>` +
          `<text x="${pad.l - 6}" y="${(y(max * f) + 3).toFixed(1)}" text-anchor="end" font-size="10" fill="#666">${escapeHtml(formatValue(metric.format, max * f))}</text>`,
      )
      .join("");
    const dots = points.length <= 60 ? points.map((p, i) => `<circle cx="${x(i).toFixed(1)}" cy="${y(p.value).toFixed(1)}" r="2.5" fill="${COLOR}"/>`).join("") : "";
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${escapeHtml(title)}"><title>${escapeHtml(title)}</title>${grid}<path d="${path}" fill="none" stroke="${COLOR}" stroke-width="2"/>${dots}${xl}</svg>`;
  }

  const shown = points.slice(0, MAX_BARS);
  const row = 22;
  const pad = { l: 190, r: 90, t: 8, b: 8 };
  const H = pad.t + pad.b + shown.length * row;
  const iw = W - pad.l - pad.r;
  const bars = shown
    .map((p, i) => {
      const yy = pad.t + i * row;
      const w = Math.max(1, (p.value / max) * iw);
      const lbl = p.label.length > 30 ? `${p.label.slice(0, 29)}...` : p.label;
      return (
        `<text x="${pad.l - 8}" y="${yy + 14}" text-anchor="end" font-size="11" fill="#333">${escapeHtml(lbl)}</text>` +
        `<rect x="${pad.l}" y="${yy + 3}" width="${w.toFixed(1)}" height="14" rx="2" fill="${COLOR}"/>` +
        `<text x="${(pad.l + w + 6).toFixed(1)}" y="${yy + 14}" font-size="11" fill="#333">${escapeHtml(formatValue(metric.format, p.value))}</text>`
      );
    })
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${escapeHtml(title)}"><title>${escapeHtml(title)}</title>${bars}</svg>`;
}
