import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { GRANULARITIES, REPORT_TZ, type Granularity } from "./time";

// Every fragment below is a constant or comes from a whitelist; user input only reaches SQL as bound parameters.
if (!/^[A-Za-z_]+\/[A-Za-z_]+$/.test(REPORT_TZ)) throw new Error("bad tz constant");

/** Order timestamp converted to IST wall-clock. createdAt is stored as UTC `timestamp` (no zone). */
export const LOCAL_TS = Prisma.raw(`((o."createdAt" AT TIME ZONE 'UTC') AT TIME ZONE '${REPORT_TZ}')`);

/** Orders that count as realised revenue. */
export const PAID = Prisma.raw(`o."status" IN ('PAID','FULFILLED')`);

export const ROW_CAP = 12_000;
const TIMEOUT_MS = 10_000;

/** Bucket key expression; identical to bucketKey() in time.ts. */
export function bucketSql(g: Granularity): Prisma.Sql {
  if (!GRANULARITIES.includes(g)) throw new Error("bad granularity");
  const fmt = g === "hour" ? `'YYYY-MM-DD"T"HH24'` : `'YYYY-MM-DD'`;
  return Prisma.sql`to_char(date_trunc(${Prisma.raw(`'${g}'`)}, ${LOCAL_TS}), ${Prisma.raw(fmt)})`;
}

export function inRange(start: Date, end: Date): Prisma.Sql {
  return Prisma.sql`o."createdAt" >= ${start} AND o."createdAt" < ${end}`;
}

/** Run a read query with a statement timeout. Rows are capped by each query's own LIMIT. */
export async function runSql<T = Record<string, unknown>>(query: Prisma.Sql): Promise<T[]> {
  return db.$transaction(
    async (tx) => {
      await tx.$executeRaw`SET LOCAL statement_timeout = 10000`;
      return tx.$queryRaw<T[]>(query);
    },
    { timeout: TIMEOUT_MS + 5_000, maxWait: 5_000 },
  );
}

export const num = (v: unknown): number => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};
