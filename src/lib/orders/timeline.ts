import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { pushTimeline, type NewTimelineEntry } from "./timeline-core";

export * from "./timeline-core";

type Tx = Prisma.TransactionClient;

/** Atomic append (row-locked read-modify-write). Pass `tx` to join an outer transaction. */
export async function appendTimeline(orderId: string, entry: NewTimelineEntry, tx?: Tx): Promise<void> {
  const run = async (t: Tx) => {
    const rows = await t.$queryRaw<{ timeline: unknown }[]>`SELECT "timeline" FROM "Order" WHERE id = ${orderId} FOR UPDATE`;
    if (rows.length === 0) return;
    const next = pushTimeline(rows[0].timeline, entry);
    await t.order.update({ where: { id: orderId }, data: { timeline: next as unknown as Prisma.InputJsonValue } });
  };
  if (tx) await run(tx);
  else await db.$transaction(run);
}

/** Best-effort variant for flows where a timeline failure must not break the main action. */
export async function appendTimelineSafe(orderId: string, entry: NewTimelineEntry): Promise<void> {
  try {
    await appendTimeline(orderId, entry);
  } catch (e) {
    console.error("timeline append failed", e instanceof Error ? e.message : "unknown");
  }
}
