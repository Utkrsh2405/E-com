// PURE scheduling rules for abandoned-checkout recovery emails (no DB, no clock reads: callers pass `now`).

export const MAX_EMAILS = 3;
export const MIN = 60_000;
export const HOUR = 60 * MIN;
export const DAY = 24 * HOUR;
/** Delay from lastActivityAt before email #1 / #2 / #3 becomes due. */
export const STEP_DELAYS_MS = [1 * HOUR, 24 * HOUR, 72 * HOUR] as const;
/** Minimum gap between two emails to the same checkout. */
export const MIN_GAP_MS = 6 * HOUR;
/** Recovery links stop working 14 days after last activity (checkout agent), so never email later than that. */
export const RECOVERY_WINDOW_MS = 14 * DAY;
/** Checkouts untouched for this long are expired by the cron. */
export const EXPIRE_AFTER_MS = 30 * DAY;

export type ScheduleConfig = {
  /** Local-time quiet window [startHour, endHour) in 0-23; start > end wraps midnight. Equal values disable it. */
  quietStartHour: number;
  quietEndHour: number;
  /** Store UTC offset in minutes (IST = 330). */
  tzOffsetMinutes: number;
};

export const DEFAULT_SCHEDULE: ScheduleConfig = { quietStartHour: 21, quietEndHour: 8, tzOffsetMinutes: 330 };

export type ScheduleRow = {
  status: string;
  emailsSent: number;
  lastEmailAt: Date | null;
  lastActivityAt: Date;
};

export function localHour(now: Date, tzOffsetMinutes: number): number {
  const shifted = new Date(now.getTime() + tzOffsetMinutes * MIN);
  return shifted.getUTCHours();
}

export function isQuietHour(now: Date, cfg: ScheduleConfig = DEFAULT_SCHEDULE): boolean {
  const { quietStartHour: s, quietEndHour: e } = cfg;
  if (s === e) return false;
  const h = localHour(now, cfg.tzOffsetMinutes);
  return s < e ? h >= s && h < e : h >= s || h < e;
}

export type Decision =
  | { due: true; step: 1 | 2 | 3 }
  | { due: false; reason: "not_open" | "max_emails" | "too_early" | "gap" | "quiet_hours" | "window_closed" };

/** Which email (if any) should go out now. Reasons are stable strings used in logs/tests. */
export function decideNext(row: ScheduleRow, now: Date, cfg: ScheduleConfig = DEFAULT_SCHEDULE): Decision {
  if (row.status !== "OPEN") return { due: false, reason: "not_open" };
  if (!Number.isInteger(row.emailsSent) || row.emailsSent < 0 || row.emailsSent >= MAX_EMAILS) return { due: false, reason: "max_emails" };
  const t = now.getTime();
  const idle = t - row.lastActivityAt.getTime();
  if (idle > RECOVERY_WINDOW_MS) return { due: false, reason: "window_closed" };
  if (idle < STEP_DELAYS_MS[row.emailsSent]) return { due: false, reason: "too_early" };
  if (row.lastEmailAt && t - row.lastEmailAt.getTime() < MIN_GAP_MS) return { due: false, reason: "gap" };
  if (isQuietHour(now, cfg)) return { due: false, reason: "quiet_hours" };
  return { due: true, step: (row.emailsSent + 1) as 1 | 2 | 3 };
}

/** Manual "send now": ignores delays and quiet hours but still honours status and the 3-email cap. */
export function decideManual(row: ScheduleRow): Decision {
  if (row.status !== "OPEN") return { due: false, reason: "not_open" };
  if (row.emailsSent >= MAX_EMAILS || row.emailsSent < 0) return { due: false, reason: "max_emails" };
  return { due: true, step: (row.emailsSent + 1) as 1 | 2 | 3 };
}

/**
 * Optimistic-claim predicate: the update only matches when nobody else advanced the row since we read it.
 * Used with updateMany({ where: claimWhere(row) }) and count === 1 means this worker owns the send.
 */
export function claimWhere(row: { id: string; emailsSent: number; lastEmailAt: Date | null }) {
  return { id: row.id, status: "OPEN", emailsSent: row.emailsSent, lastEmailAt: row.lastEmailAt };
}

/** Roll-back predicate if the send failed: only undo our own claim. */
export function releaseWhere(id: string, claimedEmailsSent: number, claimedAt: Date) {
  return { id, status: "OPEN", emailsSent: claimedEmailsSent, lastEmailAt: claimedAt };
}

/** Earliest time the next email can become due, ignoring quiet hours (for the admin UI). */
export function nextDueAt(row: ScheduleRow): Date | null {
  if (row.status !== "OPEN" || row.emailsSent >= MAX_EMAILS) return null;
  let t = row.lastActivityAt.getTime() + STEP_DELAYS_MS[row.emailsSent];
  if (row.lastEmailAt) t = Math.max(t, row.lastEmailAt.getTime() + MIN_GAP_MS);
  return new Date(t);
}
