// Server only: writes performance samples. Never throws; drops samples rather than pile up on a slow database.
import { db } from "@/lib/db";

export const RETENTION_DAYS = 30;
const PURGE_EVERY_MS = 60 * 60_000;
const MAX_PENDING = 20;

export type Sample = { kind: "vital" | "api"; name: string; value: number; path: string; device?: string; status?: number };

let pending = 0;
let lastPurge = 0;

export async function saveSample(sample: Sample): Promise<void> {
  if (pending >= MAX_PENDING) return;
  pending++;
  try {
    await db.perfSample.create({ data: sample });
    if (Date.now() - lastPurge > PURGE_EVERY_MS) {
      lastPurge = Date.now();
      await db.perfSample.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - RETENTION_DAYS * 86_400_000) } } });
    }
  } catch {
    // Metrics must never affect the request (e.g. table not migrated yet).
  } finally {
    pending--;
  }
}
