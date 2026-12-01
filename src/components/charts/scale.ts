// Pure scale / tick / path / palette helpers shared by every chart. No DOM access.

/** Colorblind-safe categorical palette (Okabe-Ito). Works on both light and dark surfaces (>= 3:1 vs both). */
export const PALETTE = [
  "#0072B2", // blue
  "#E69F00", // orange
  "#009E73", // green
  "#CC79A7", // pink
  "#56B4E9", // sky
  "#D55E00", // vermillion
  "#8A8A00", // olive (Okabe yellow darkened for contrast on light)
  "#7A7A8C", // grey
] as const;

/** Series colour by position. */
export const seriesColor = (i: number) => PALETTE[((i % PALETTE.length) + PALETTE.length) % PALETTE.length];

/** Deterministic colour for a category name (same name -> same colour on every chart). */
export function colorFor(key: string): string {
  let h = 5381;
  for (let i = 0; i < key.length; i++) h = ((h << 5) + h + key.charCodeAt(i)) >>> 0;
  return PALETTE[h % PALETTE.length];
}

/** "Nice" number (1, 2, 5 x 10^n) at or above/near `range`. */
function niceNum(range: number, round: boolean): number {
  const exp = Math.floor(Math.log10(range));
  const f = range / Math.pow(10, exp);
  let nf: number;
  if (round) nf = f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10;
  else nf = f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10;
  return nf * Math.pow(10, exp);
}

export interface Ticks {
  ticks: number[];
  min: number;
  max: number;
  step: number;
}

/** Axis ticks covering [min,max] with about `count` intervals. Always returns at least 2 ticks. */
export function niceTicks(min: number, max: number, count = 5): Ticks {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return { ticks: [0, 1], min: 0, max: 1, step: 1 };
  if (min === max) {
    if (min === 0) return { ticks: [0, 1], min: 0, max: 1, step: 1 };
    max = min > 0 ? min * 1.1 : min * 0.9;
    [min, max] = [Math.min(min, max), Math.max(min, max)];
  }
  const range = niceNum(max - min, false);
  const step = niceNum(range / Math.max(1, count), true);
  const nmin = Math.floor(min / step) * step;
  const nmax = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  const decimals = Math.max(0, -Math.floor(Math.log10(step)) + 1);
  for (let v = nmin; v <= nmax + step / 2 && ticks.length < 50; v += step) ticks.push(Number(v.toFixed(decimals)));
  return { ticks, min: nmin, max: nmax, step };
}

export type Scale = ((v: number) => number) & { domain: [number, number]; range: [number, number] };

/** Linear scale; degenerate domains map to the range midpoint. */
export function linearScale(d0: number, d1: number, r0: number, r1: number): Scale {
  const f = ((v: number) => (d1 === d0 ? (r0 + r1) / 2 : r0 + ((v - d0) / (d1 - d0)) * (r1 - r0))) as Scale;
  f.domain = [d0, d1];
  f.range = [r0, r1];
  return f;
}

/** Evenly spaced x positions for n categories (points sit at band centres so bars and lines align). */
export function bandPositions(n: number, r0: number, r1: number): { x: (i: number) => number; band: number } {
  const band = n > 0 ? (r1 - r0) / n : 0;
  return { x: (i) => r0 + band * i + band / 2, band };
}

/** Index of the nearest band for a pointer x. Clamped to [0,n-1]; -1 when n = 0. */
export function nearestIndex(px: number, r0: number, r1: number, n: number): number {
  if (n <= 0) return -1;
  const band = (r1 - r0) / n;
  if (band <= 0) return 0;
  return Math.max(0, Math.min(n - 1, Math.floor((px - r0) / band)));
}

export type Pt = [number, number | null];

const f2 = (n: number) => (Math.round(n * 100) / 100).toString();

/** Split into runs of non-null points (null = gap). */
function runs(points: readonly Pt[]): [number, number][][] {
  const out: [number, number][][] = [];
  let cur: [number, number][] = [];
  for (const [x, y] of points) {
    if (y === null || !Number.isFinite(y)) {
      if (cur.length) out.push(cur);
      cur = [];
    } else cur.push([x, y]);
  }
  if (cur.length) out.push(cur);
  return out;
}

/** Monotone cubic (Fritsch-Carlson) control tangents so smoothing never overshoots the data. */
function tangents(p: readonly [number, number][]): number[] {
  const n = p.length;
  const d: number[] = [];
  const m: number[] = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) d.push((p[i + 1][1] - p[i][1]) / (p[i + 1][0] - p[i][0] || 1));
  if (n < 2) return m;
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) {
      m[i] = 0;
      m[i + 1] = 0;
      continue;
    }
    const a = m[i] / d[i];
    const b = m[i + 1] / d[i];
    const s = a * a + b * b;
    if (s > 9) {
      const t = 3 / Math.sqrt(s);
      m[i] = t * a * d[i];
      m[i + 1] = t * b * d[i];
    }
  }
  return m;
}

function segment(p: readonly [number, number][], smooth: boolean): string {
  if (p.length === 1) return `M${f2(p[0][0])},${f2(p[0][1])}`;
  let d = `M${f2(p[0][0])},${f2(p[0][1])}`;
  if (!smooth || p.length < 3) {
    for (let i = 1; i < p.length; i++) d += `L${f2(p[i][0])},${f2(p[i][1])}`;
    return d;
  }
  const m = tangents(p);
  for (let i = 0; i < p.length - 1; i++) {
    const dx = (p[i + 1][0] - p[i][0]) / 3;
    d += `C${f2(p[i][0] + dx)},${f2(p[i][1] + m[i] * dx)} ${f2(p[i + 1][0] - dx)},${f2(p[i + 1][1] - m[i + 1] * dx)} ${f2(p[i + 1][0])},${f2(p[i + 1][1])}`;
  }
  return d;
}

/** SVG path for a line through (x, y|null) points; nulls break the line. Empty string when there is no data. */
export function linePath(points: readonly Pt[], smooth: boolean): string {
  return runs(points)
    .map((r) => segment(r, smooth))
    .join("");
}

/** Closed SVG path filling from the line down to `baseY`. */
export function areaPath(points: readonly Pt[], baseY: number, smooth: boolean): string {
  return runs(points)
    .map((r) => `${segment(r, smooth)}L${f2(r[r.length - 1][0])},${f2(baseY)}L${f2(r[0][0])},${f2(baseY)}Z`)
    .join("");
}

/** Cumulative stacking: returns [lower, upper] per series per index. Negative values are clamped to 0. */
export function stack(values: readonly (readonly number[])[]): [number, number][][] {
  const n = values.reduce((m, v) => Math.max(m, v.length), 0);
  const acc = new Array<number>(n).fill(0);
  return values.map((series) =>
    Array.from({ length: n }, (_, i) => {
      const lo = acc[i];
      acc[i] += Math.max(0, series[i] ?? 0);
      return [lo, acc[i]] as [number, number];
    }),
  );
}

/** Heat intensity 0..1 (sqrt-compressed so a single hot cell does not wash everything else out). */
export function heatLevel(v: number, max: number): number {
  if (!(max > 0) || !(v > 0)) return 0;
  return Math.sqrt(Math.min(1, v / max));
}

/** Pick about `max` evenly spaced label indices out of n (always includes the first). */
export function labelIndices(n: number, max: number): number[] {
  if (n <= 0) return [];
  if (n <= max) return Array.from({ length: n }, (_, i) => i);
  const step = Math.ceil(n / max);
  const out: number[] = [];
  for (let i = 0; i < n; i += step) out.push(i);
  return out;
}
