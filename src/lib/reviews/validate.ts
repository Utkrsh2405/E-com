// Pure review validation / aggregation. Reviews are PLAIN TEXT: control chars stripped, no HTML rendering anywhere.
import { z } from "zod";

export const REVIEW_LIMITS = { name: 60, title: 100, body: 2000, bodyMin: 10, reply: 1000 } as const;
const CONTROL = new RegExp("[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]", "g");

/** Strip control/bidi chars, normalise newlines, collapse blank runs, trim. Keeps ordinary newlines. */
export function cleanPlain(s: string): string {
  return s
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(CONTROL, "")
    .replace(/[ \t]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const URL_RE = /(?:https?:\/\/|www\.)\S+/gi;
export const countLinks = (s: string) => (s.match(URL_RE) ?? []).length;

const text = (max: number, min = 0) =>
  z
    .string()
    .transform(cleanPlain)
    .pipe(z.string().min(min, min ? `Please write at least ${min} characters.` : undefined).max(max, `Keep it under ${max} characters.`));

export const reviewInputSchema = z
  .object({
    productId: z.string().min(1).max(64),
    rating: z.coerce.number().int().min(1, "Choose a rating.").max(5, "Choose a rating."),
    title: text(REVIEW_LIMITS.title).optional().default(""),
    body: text(REVIEW_LIMITS.body, REVIEW_LIMITS.bodyMin),
    name: text(REVIEW_LIMITS.name, 2),
    /** honeypot: must be empty */
    website: z.string().max(0).optional().default(""),
  })
  .refine((v) => countLinks(v.body) + countLinks(v.title) <= 1, { message: "Please remove links from your review.", path: ["body"] });

export type ReviewInput = z.infer<typeof reviewInputSchema>;

export const replySchema = text(REVIEW_LIMITS.reply, 1);

export type RatingSummary = { count: number; average: number; distribution: Record<1 | 2 | 3 | 4 | 5, number> };

/** Aggregate 1-5 ratings; ignores anything outside 1..5 / non-integers. Average rounded to 1 decimal. */
export function aggregateRatings(ratings: Iterable<number>): RatingSummary {
  const distribution: RatingSummary["distribution"] = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let sum = 0;
  let count = 0;
  for (const r of ratings) {
    if (!Number.isInteger(r) || r < 1 || r > 5) continue;
    distribution[r as 1 | 2 | 3 | 4 | 5]++;
    sum += r;
    count++;
  }
  return { count, average: count ? Math.round((sum / count) * 10) / 10 : 0, distribution };
}

/** Build a summary from a groupBy-style [{rating, count}] list. */
export function summaryFromGroups(groups: { rating: number; count: number }[]): RatingSummary {
  const flat: number[] = [];
  for (const g of groups) for (let i = 0; i < Math.min(g.count, 1_000_000); i++) flat.push(g.rating);
  return aggregateRatings(flat);
}

/** Percent (0-100) of reviews at a star level, for summary bars. */
export const barPercent = (s: RatingSummary, star: 1 | 2 | 3 | 4 | 5) => (s.count ? Math.round((s.distribution[star] / s.count) * 100) : 0);

/** CSV cell safe against spreadsheet formula injection. */
export function csvCell(v: unknown): string {
  let s = v == null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
