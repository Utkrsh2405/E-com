import { revalidateTag } from "next/cache";
import { db } from "@/lib/db";

/**
 * Typed key/value settings backed by the StoreSetting table.
 * - Reads are NOT wrapped in 'use cache' here (callers may wrap their own cached readers and tag them
 *   with settingTag(key)); this keeps secrets/PII decisions with the caller.
 * - Writes revalidate settingTag(key) so tagged readers refresh immediately.
 * Never store secrets here: use the encrypted IntegrationConfig vault for credentials.
 */
export const settingTag = (key: string) => `setting:${key}`;

export async function getSetting<T>(key: string, parse: (v: unknown) => T, fallback: T): Promise<T> {
  try {
    const row = await db.storeSetting.findUnique({ where: { key } });
    if (!row) return fallback;
    return parse(row.value);
  } catch {
    // Missing table/DB outage or invalid stored JSON must never take a storefront page down.
    return fallback;
  }
}

/** Callers must validate `value` (zod) BEFORE calling this and check permissions + audit themselves. */
export async function setSetting(key: string, value: unknown): Promise<void> {
  const json = value as object;
  await db.storeSetting.upsert({ where: { key }, update: { value: json }, create: { key, value: json } });
  revalidateTag(settingTag(key), "max");
}

/** Atomic counter (e.g. PID sequence): returns the next integer, starting at 1. */
export async function nextCounter(key: string): Promise<number> {
  const rows = await db.$queryRaw<{ n: number }[]>`
    INSERT INTO "StoreSetting" ("key", "value", "updatedAt")
    VALUES (${"counter:" + key}, '1'::jsonb, NOW())
    ON CONFLICT ("key") DO UPDATE
      SET "value" = to_jsonb((("StoreSetting"."value")::text)::int + 1), "updatedAt" = NOW()
    RETURNING (("value")::text)::int AS n`;
  return Number(rows[0].n);
}
