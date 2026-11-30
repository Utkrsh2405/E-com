export type ProviderCheck = "PENDING" | "CAPTURED" | "FAILED" | "REFUNDED" | "ERROR";

/** Pure: the createdAt cutoff; orders created before this are candidates for expiry. */
export function expiryCutoff(now: Date, olderThanMinutes: number): Date {
  const mins = Number.isFinite(olderThanMinutes) ? Math.max(1, Math.floor(olderThanMinutes)) : 60;
  return new Date(now.getTime() - mins * 60_000);
}

/**
 * Pure: an order may be expired only if no provider check reported money (CAPTURED/REFUNDED)
 * and no check failed to run (ERROR): in doubt, leave it for the webhook / next run.
 */
export function canExpire(checks: readonly ProviderCheck[]): boolean {
  return checks.every((c) => c === "PENDING" || c === "FAILED");
}
