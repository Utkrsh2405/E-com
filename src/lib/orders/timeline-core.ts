/**
 * Order.timeline is an append-only JSON array of { at, by, type, text, amountPaise?, state? }.
 * Helpers are pure (testable); `appendTimeline` does the atomic DB write under a row lock.
 * Never put secrets or PII (emails, addresses) in `text`.
 */

export const TIMELINE_CAP = 200;
export const TIMELINE_TYPES = ["created", "placed", "status", "note", "payment", "shipment", "email", "refund", "return", "edit", "tag", "discount"] as const;
export type TimelineType = (typeof TIMELINE_TYPES)[number];

export type TimelineEntry = {
  at: string; // ISO
  by: string | null; // user id, or null for system/customer
  type: TimelineType;
  text: string;
  amountPaise?: number;
  state?: "pending" | "done";
  ref?: string;
};

export type NewTimelineEntry = Omit<TimelineEntry, "at"> & { at?: string };

export function parseTimeline(raw: unknown): TimelineEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: TimelineEntry[] = [];
  for (const e of raw) {
    if (!e || typeof e !== "object") continue;
    const r = e as Record<string, unknown>;
    if (typeof r.at !== "string" || typeof r.text !== "string") continue;
    const type = (TIMELINE_TYPES as readonly string[]).includes(String(r.type)) ? (r.type as TimelineType) : "edit";
    out.push({
      at: r.at,
      by: typeof r.by === "string" ? r.by : null,
      type,
      text: r.text.slice(0, 500),
      ...(typeof r.amountPaise === "number" && Number.isFinite(r.amountPaise) ? { amountPaise: Math.trunc(r.amountPaise) } : {}),
      ...(r.state === "pending" || r.state === "done" ? { state: r.state } : {}),
      ...(typeof r.ref === "string" ? { ref: r.ref.slice(0, 64) } : {}),
    });
  }
  return out;
}

/** Appends and caps the list. Eviction drops the oldest entries but never refund records (they drive refund limits). */
export function pushTimeline(existing: unknown, entry: NewTimelineEntry, cap = TIMELINE_CAP, now = new Date()): TimelineEntry[] {
  const list = parseTimeline(existing);
  list.push({ ...entry, text: entry.text.slice(0, 500), at: entry.at ?? now.toISOString() });
  let over = list.length - cap;
  if (over <= 0) return list;
  return list.filter((e) => {
    if (over > 0 && e.type !== "refund") {
      over--;
      return false;
    }
    return true;
  });
}

/** Sum of refund records (pending reservations count so concurrent refunds cannot over-refund). */
export function refundedSoFar(raw: unknown): number {
  return parseTimeline(raw).reduce((s, e) => (e.type === "refund" && e.amountPaise ? s + e.amountPaise : s), 0);
}

