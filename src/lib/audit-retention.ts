import { db } from "@/lib/db";

const DAY = 86_400_000;

/** Deletes audit rows older than `days` (default 365). Run from the cron route. */
export async function purgeAuditLog(days = 365): Promise<number> {
  const r = await db.auditLog.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - days * DAY) } } });
  return r.count;
}
