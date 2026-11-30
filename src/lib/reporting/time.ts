// Pure time helpers. All reporting is done in Asia/Kolkata, which has no DST (fixed +05:30), so "wall clock"
// maths can use a constant offset. A "wall" timestamp is epoch-ms shifted by the offset so UTC getters read IST.
export const REPORT_TZ = "Asia/Kolkata";
export const IST_OFFSET_MS = 19_800_000;
export const DAY_MS = 86_400_000;
export const GRANULARITIES = ["hour", "day", "week", "month"] as const;
export type Granularity = (typeof GRANULARITIES)[number];

const YMD = /^(\d{4})-(\d{2})-(\d{2})$/;
const p2 = (n: number) => String(n).padStart(2, "0");

/** Parse YYYY-MM-DD (strict, real calendar date) to the UTC-midnight "wall" ms; null when invalid. */
export function parseYmd(s: unknown): number | null {
  if (typeof s !== "string") return null;
  const m = YMD.exec(s);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const ms = Date.UTC(y, mo - 1, d);
  const dt = new Date(ms);
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return ms;
}

export function wallToYmd(wallMs: number): string {
  const d = new Date(wallMs);
  return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`;
}

/** YYYY-MM-DD of an instant as seen in IST. */
export function istYmd(instant: Date | number = Date.now()): string {
  return wallToYmd(+instant + IST_OFFSET_MS);
}

export function addDays(ymd: string, n: number): string {
  const w = parseYmd(ymd);
  if (w === null) throw new Error("bad date");
  return wallToYmd(w + n * DAY_MS);
}

/** Inclusive number of days from..to. */
export function daysInclusive(from: string, to: string): number {
  const a = parseYmd(from);
  const b = parseYmd(to);
  if (a === null || b === null) throw new Error("bad date");
  return Math.round((b - a) / DAY_MS) + 1;
}

/** Same calendar day one year earlier (29 Feb maps to 28 Feb). */
export function minusYear(ymd: string): string {
  const w = parseYmd(ymd);
  if (w === null) throw new Error("bad date");
  const d = new Date(w);
  const y = d.getUTCFullYear() - 1;
  const mo = d.getUTCMonth();
  const day = Math.min(d.getUTCDate(), new Date(Date.UTC(y, mo + 1, 0)).getUTCDate());
  return wallToYmd(Date.UTC(y, mo, day));
}

/** Real instant of IST midnight at the start of `ymd`. */
export function istStartOfDay(ymd: string): Date {
  const w = parseYmd(ymd);
  if (w === null) throw new Error("bad date");
  return new Date(w - IST_OFFSET_MS);
}

/** Start of the bucket (in wall ms) that contains wallMs. Weeks start Monday (matches Postgres date_trunc). */
export function bucketStartWall(wallMs: number, g: Granularity): number {
  const d = new Date(wallMs);
  switch (g) {
    case "hour":
      return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours());
    case "day":
      return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
    case "week": {
      const day = (d.getUTCDay() + 6) % 7; // Monday = 0
      return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day);
    }
    case "month":
      return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
  }
}

export function keyFromWall(wallStart: number, g: Granularity): string {
  const d = new Date(wallStart);
  const ymd = `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`;
  return g === "hour" ? `${ymd}T${p2(d.getUTCHours())}` : ymd;
}

/** Bucket key of an instant, identical to the key SQL produces (see sql.ts). */
export function bucketKey(instant: Date | number, g: Granularity): string {
  return keyFromWall(bucketStartWall(+instant + IST_OFFSET_MS, g), g);
}

export const MAX_BUCKETS = 10_000;

/** Every bucket key covering from..to inclusive (IST dates), zero-fill friendly. */
export function enumerateBuckets(from: string, to: string, g: Granularity): string[] {
  const a = parseYmd(from);
  const b = parseYmd(to);
  if (a === null || b === null || b < a) return [];
  const endExclusive = b + DAY_MS;
  const out: string[] = [];
  let cur = bucketStartWall(a, g);
  while (cur < endExclusive && out.length < MAX_BUCKETS) {
    out.push(keyFromWall(cur, g));
    if (g === "hour") cur += 3_600_000;
    else if (g === "day") cur += DAY_MS;
    else if (g === "week") cur += 7 * DAY_MS;
    else {
      const d = new Date(cur);
      cur = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
    }
  }
  return out;
}

/** Hourly buckets over more than a month are unreadable and expensive: coarsen automatically. */
export function effectiveGranularity(days: number, requested: Granularity | "auto"): Granularity {
  const auto: Granularity = days <= 2 ? "hour" : days <= 92 ? "day" : days <= 200 ? "week" : "month";
  if (requested === "auto") return auto;
  if (requested === "hour" && days > 31) return "day";
  return requested;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function hourLabel(h: number): string {
  const hh = ((h % 24) + 24) % 24;
  const suffix = hh < 12 ? "AM" : "PM";
  const n = hh % 12 === 0 ? 12 : hh % 12;
  return `${n} ${suffix}`;
}

/** Human label for a bucket key. */
export function bucketLabel(key: string, g: Granularity): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}))?$/.exec(key);
  if (!m) return key;
  const mon = MONTHS[Number(m[2]) - 1] ?? m[2];
  const day = Number(m[3]);
  if (g === "month") return `${mon} ${m[1]}`;
  if (g === "hour") return `${day} ${mon}, ${hourLabel(Number(m[4] ?? 0))}`;
  if (g === "week") return `Wk of ${day} ${mon}`;
  return `${day} ${mon}`;
}

export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
