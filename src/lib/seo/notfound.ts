import { db } from "@/lib/db";
import { limitBy } from "@/lib/rate-limit";
import { normalizeNotFoundPath, normalizeReferrer } from "./notfound-path";

export { normalizeNotFoundPath, normalizeReferrer, MAX_NOTFOUND_PATH } from "./notfound-path";

/** 404 monitor core. Pure normalizers + a never-throwing recorder (NotFoundLog: one row per path). */
export const MAX_NOTFOUND_ROWS = 5000;

/** Records a 404 hit. Rate-limited per path and globally; swallows every error (must never break a 404 page). */
export async function recordNotFound(rawPath: string, rawReferrer?: string | null): Promise<void> {
  try {
    const path = normalizeNotFoundPath(rawPath);
    if (!path) return;
    const [perPath, global] = await Promise.all([limitBy("nf-path", path, 3, 60), limitBy("nf-all", "all", 120, 60)]);
    if (!perPath || !global) return;
    const referrer = normalizeReferrer(rawReferrer);
    const existing = await db.notFoundLog.findUnique({ where: { path }, select: { path: true } });
    if (existing) {
      await db.notFoundLog.update({ where: { path }, data: { hits: { increment: 1 }, lastSeenAt: new Date(), ...(referrer ? { referrer } : {}) } });
      return;
    }
    if ((await db.notFoundLog.count()) >= MAX_NOTFOUND_ROWS) return; // cap table growth (scanner floods)
    await db.notFoundLog.create({ data: { path, referrer } }).catch(() =>
      db.notFoundLog.update({ where: { path }, data: { hits: { increment: 1 }, lastSeenAt: new Date() } }),
    );
  } catch {
    /* swallow */
  }
}
