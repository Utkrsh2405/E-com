import type { ChartType, ValueFormat } from "./catalog";
import { escapeHtml, formatValue } from "./format";
import type { ReportResult } from "./run";

// Dependency-free, theme-aware SVG charts. Text uses currentColor so the surrounding card colour (light or dark) applies.
// Every string that reaches the markup is escaped. Returns null when there is nothing to plot.

export const PALETTE = ["#6366f1", "#06b6d4", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#ec4899", "#14b8a6", "#f97316", "#84cc16"];

const W = 760;
const compactFmt = new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 });

function axisLabel(format: ValueFormat, v: number): string {
  if (format === "money") return `₹${compactFmt.format(v / 100)}`;
  if (format === "percent") return `${v.toFixed(0)}%`;
  if (format === "decimal") return v.toFixed(1);
  return compactFmt.format(v);
}

const f1 = (n: number) => n.toFixed(1);
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

interface Series {
  name: string;
  values: number[];
}
interface Plot {
  labels: string[];
  series: Series[];
  time: boolean;
}

/** Turns a result into categories + series. Two dimensions with a time first dimension become one series per second-dimension value. */
function toPlot(result: ReportResult, metricKey: string): { plot: Plot; metric: ReportResult["columns"][number] } | null {
  const dims = result.columns.filter((c) => c.kind === "dimension");
  const metric = result.columns.find((c) => c.key === metricKey && c.kind === "metric");
  if (!dims.length || !metric || !result.rows.length) return null;

  if (dims.length === 2 && dims[0].time) {
    const labels: string[] = [];
    const seen = new Set<string>();
    const totals = new Map<string, number>();
    for (const r of result.rows) {
      const x = String(r[dims[0].key]);
      if (!seen.has(x)) {
        seen.add(x);
        labels.push(x);
      }
      const s = String(r[dims[1].key]);
      totals.set(s, (totals.get(s) ?? 0) + (Number(r[metric.key]) || 0));
    }
    const top = [...totals.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k]) => k);
    const series = top.map((name) => ({
      name,
      values: labels.map((x) => {
        const row = result.rows.find((r) => String(r[dims[0].key]) === x && String(r[dims[1].key]) === name);
        return row ? Number(row[metric.key]) || 0 : 0;
      }),
    }));
    return { plot: { labels, series, time: true }, metric };
  }

  const labels = result.rows.map((r) => dims.map((d) => String(r[d.key])).join(" / "));
  const values = result.rows.map((r) => Number(r[metric.key]) || 0);
  return { plot: { labels, series: [{ name: metric.label, values }], time: dims.length === 1 && !!dims[0].time }, metric };
}

export function resolveChartType(requested: ChartType | undefined, plot: { time: boolean; series: Series[]; labels: string[] }): Exclude<ChartType, "auto"> {
  if (requested && requested !== "auto") {
    if (requested === "donut" && plot.series.length > 1) return "bar";
    return requested;
  }
  if (plot.time) return plot.labels.length > 1 ? "area" : "bar";
  return "hbar";
}

function legend(series: Series[], y: number): string {
  if (series.length < 2) return "";
  let x = 8;
  return series
    .map((s, i) => {
      const item = `<rect x="${x}" y="${y - 8}" width="10" height="10" rx="3" fill="${PALETTE[i % PALETTE.length]}"/><text x="${x + 15}" y="${y + 1}" font-size="11" fill="currentColor" opacity="0.8">${escapeHtml(clip(s.name, 18))}</text>`;
      x += 28 + Math.min(18, s.name.length) * 6.2;
      return item;
    })
    .join("");
}

function defs(uid: string, n: number): string {
  return `<defs>${PALETTE.slice(0, Math.max(n, 1))
    .map(
      (c, i) =>
        `<linearGradient id="${uid}g${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c}" stop-opacity="0.55"/><stop offset="1" stop-color="${c}" stop-opacity="0.02"/></linearGradient>` +
        `<linearGradient id="${uid}b${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c}"/><stop offset="1" stop-color="${c}" stop-opacity="0.65"/></linearGradient>`,
    )
    .join("")}</defs>`;
}

function wrap(title: string, H: number, body: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${escapeHtml(title)}"><title>${escapeHtml(title)}</title>${body}</svg>`;
}

export function buildChartSvg(result: ReportResult, metricKey: string, requested: ChartType = "auto", uid = "c"): string | null {
  const built = toPlot(result, metricKey);
  if (!built) return null;
  const { plot, metric } = built;
  const dims = result.columns.filter((c) => c.kind === "dimension");
  const title = `${metric.label} by ${dims.map((d) => d.label).join(" / ")}`;
  const type = resolveChartType(requested, plot);
  const fmt = (v: number) => formatValue(metric.format, v);

  if (type === "donut") return donut(plot, metric.format, title, uid, fmt);
  if (type === "hbar") return hbar(plot, metric.format, title, uid, fmt);
  return vertical(plot, metric.format, title, uid, fmt, type);
}

function vertical(plot: Plot, format: ValueFormat, title: string, uid: string, fmt: (v: number) => string, type: "line" | "area" | "bar"): string {
  const multi = plot.series.length > 1;
  const labels = type === "bar" ? plot.labels.slice(0, 40) : plot.labels;
  const n = labels.length;
  const H = 300;
  const pad = { l: 56, r: 16, t: multi ? 34 : 14, b: 40 };
  const iw = W - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const max = Math.max(1, ...plot.series.flatMap((s) => s.values.slice(0, n)));
  const y = (v: number) => pad.t + ih - (v / max) * ih;
  const grid = [0, 0.25, 0.5, 0.75, 1]
    .map((f) => {
      const yy = f === 0 ? y(0) : y(max * f);
      return `<line x1="${pad.l}" x2="${W - pad.r}" y1="${f1(yy)}" y2="${f1(yy)}" stroke="currentColor" opacity="${f === 0 ? 0.25 : 0.1}" ${f === 0 ? "" : 'stroke-dasharray="3 4"'}/><text x="${pad.l - 8}" y="${f1(yy + 3.5)}" text-anchor="end" font-size="10" fill="currentColor" opacity="0.6">${escapeHtml(axisLabel(format, max * f))}</text>`;
    })
    .join("");
  const step = Math.max(1, Math.ceil(n / 9));
  const xLabel = (i: number, xx: number) =>
    i % step === 0
      ? `<text x="${f1(xx)}" y="${H - 16}" text-anchor="middle" font-size="10" fill="currentColor" opacity="0.65">${escapeHtml(clip(plot.time && /^\d{4}-\d{2}-\d{2}$/.test(labels[i]) ? labels[i].slice(5) : labels[i], 11))}</text>`
      : "";

  let body = defs(uid, plot.series.length) + grid;
  if (type === "bar") {
    const slot = iw / n;
    const groupW = Math.min(46, slot * 0.7);
    const bw = groupW / plot.series.length;
    plot.series.forEach((s, si) => {
      s.values.slice(0, n).forEach((v, i) => {
        const cx = pad.l + slot * i + slot / 2;
        const x = cx - groupW / 2 + bw * si;
        const h = Math.max(v > 0 ? 2 : 0, (v / max) * ih);
        body += `<rect x="${f1(x + 1)}" y="${f1(pad.t + ih - h)}" width="${f1(Math.max(2, bw - 2))}" height="${f1(h)}" rx="4" fill="url(#${uid}b${si % PALETTE.length})"><title>${escapeHtml(`${labels[i]}${multi ? ` · ${s.name}` : ""}: ${fmt(v)}`)}</title></rect>`;
      });
    });
    labels.forEach((_, i) => (body += xLabel(i, pad.l + (iw / n) * i + iw / n / 2)));
  } else {
    const x = (i: number) => pad.l + (n === 1 ? iw / 2 : (i / (n - 1)) * iw);
    plot.series.forEach((s, si) => {
      const color = PALETTE[si % PALETTE.length];
      const pts = s.values.map((v, i) => `${f1(x(i))},${f1(y(v))}`);
      const line = `M${pts.join(" L")}`;
      if (type === "area") body += `<path d="${line} L${f1(x(n - 1))},${f1(y(0))} L${f1(x(0))},${f1(y(0))} Z" fill="url(#${uid}g${si % PALETTE.length})"/>`;
      body += `<path d="${line}" fill="none" stroke="${color}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>`;
      if (n <= 45) s.values.forEach((v, i) => (body += `<circle cx="${f1(x(i))}" cy="${f1(y(v))}" r="3.2" fill="${color}" stroke="white" stroke-width="1.2"><title>${escapeHtml(`${labels[i]}${multi ? ` · ${s.name}` : ""}: ${fmt(v)}`)}</title></circle>`));
    });
    labels.forEach((_, i) => (body += xLabel(i, x(i))));
  }
  body += legend(plot.series, 14);
  return wrap(title, H, body);
}

function hbar(plot: Plot, format: ValueFormat, title: string, uid: string, fmt: (v: number) => string): string {
  const s = plot.series[0];
  const order = s.values.map((v, i) => i).sort((a, b) => s.values[b] - s.values[a]).slice(0, 20);
  const row = 28;
  const pad = { l: 200, r: 96, t: 6, b: 6 };
  const H = pad.t + pad.b + order.length * row;
  const iw = W - pad.l - pad.r;
  const max = Math.max(1, ...order.map((i) => s.values[i]));
  const body = order
    .map((idx, rank) => {
      const yy = pad.t + rank * row;
      const w = Math.max(3, (s.values[idx] / max) * iw);
      const color = PALETTE[0];
      return (
        `<text x="${pad.l - 10}" y="${yy + 17}" text-anchor="end" font-size="12" fill="currentColor" opacity="0.85">${escapeHtml(clip(plot.labels[idx], 30))}</text>` +
        `<rect x="${pad.l}" y="${yy + 4}" width="${iw}" height="18" rx="9" fill="currentColor" opacity="0.06"/>` +
        `<rect x="${pad.l}" y="${yy + 4}" width="${f1(w)}" height="18" rx="9" fill="${color}" opacity="${f1(1 - rank * 0.025)}"><title>${escapeHtml(`${plot.labels[idx]}: ${fmt(s.values[idx])}`)}</title></rect>` +
        `<text x="${f1(W - pad.r + 8)}" y="${yy + 17}" font-size="12" font-weight="600" fill="currentColor">${escapeHtml(axisLabel(format, s.values[idx]) === "" ? "" : fmt(s.values[idx]))}</text>`
      );
    })
    .join("");
  return wrap(title, H, defs(uid, 1) + body);
}

function donut(plot: Plot, format: ValueFormat, title: string, uid: string, fmt: (v: number) => string): string {
  const s = plot.series[0];
  const order = s.values.map((v, i) => i).filter((i) => s.values[i] > 0).sort((a, b) => s.values[b] - s.values[a]);
  const top = order.slice(0, 7);
  const items = top.map((i) => ({ name: plot.labels[i], value: s.values[i] }));
  const rest = order.slice(7).reduce((a, i) => a + s.values[i], 0);
  if (rest > 0) items.push({ name: "Other", value: rest });
  const total = items.reduce((a, b) => a + b.value, 0);
  if (total <= 0) return wrap(title, 60, `<text x="20" y="34" font-size="13" fill="currentColor" opacity="0.7">Nothing to show</text>`);
  const H = Math.max(260, 40 + items.length * 28);
  const cx = 190, cy = H / 2, R = 105, r = 66;
  let a0 = -Math.PI / 2;
  let body = "";
  items.forEach((it, i) => {
    const frac = it.value / total;
    const a1 = a0 + Math.min(frac, 0.9999) * Math.PI * 2;
    const large = a1 - a0 > Math.PI ? 1 : 0;
    const p = (a: number, rad: number) => `${f1(cx + Math.cos(a) * rad)},${f1(cy + Math.sin(a) * rad)}`;
    body += `<path d="M${p(a0, R)} A${R},${R} 0 ${large} 1 ${p(a1, R)} L${p(a1, r)} A${r},${r} 0 ${large} 0 ${p(a0, r)} Z" fill="${PALETTE[i % PALETTE.length]}" stroke="white" stroke-width="2"><title>${escapeHtml(`${it.name}: ${fmt(it.value)} (${(frac * 100).toFixed(1)}%)`)}</title></path>`;
    const ly = (H - items.length * 28) / 2 + i * 28 + 14;
    body += `<rect x="360" y="${f1(ly - 10)}" width="12" height="12" rx="4" fill="${PALETTE[i % PALETTE.length]}"/>` +
      `<text x="380" y="${f1(ly)}" font-size="12.5" fill="currentColor">${escapeHtml(clip(it.name, 24))}</text>` +
      `<text x="${W - 16}" y="${f1(ly)}" text-anchor="end" font-size="12.5" font-weight="600" fill="currentColor">${escapeHtml(fmt(it.value))} <tspan opacity="0.55" font-weight="400">${(frac * 100).toFixed(0)}%</tspan></text>`;
    a0 = a1;
  });
  body += `<text x="${cx}" y="${cy - 2}" text-anchor="middle" font-size="11" fill="currentColor" opacity="0.6">Total</text><text x="${cx}" y="${cy + 18}" text-anchor="middle" font-size="17" font-weight="700" fill="currentColor">${escapeHtml(axisLabel(format, total))}</text>`;
  return wrap(title, H, body);
}

/** Tiny inline sparkline for KPI tiles. Values only; returns an SVG string. */
export function sparkline(values: number[], color = PALETTE[0], uid = "s"): string {
  if (values.length < 2) return "";
  const w = 120, h = 36;
  const max = Math.max(...values), min = Math.min(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => `${f1((i / (values.length - 1)) * w)},${f1(h - 3 - ((v - min) / span) * (h - 8))}`);
  return `<svg viewBox="0 0 ${w} ${h}" width="100%" height="${h}" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="${uid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity="0.35"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs><path d="M${pts.join(" L")} L${w},${h} L0,${h} Z" fill="url(#${uid})"/><path d="M${pts.join(" L")}" fill="none" stroke="${color}" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>`;
}
