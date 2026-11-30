import { Prisma } from "@/generated/prisma/client";
import { revalidateTag } from "next/cache";
import { db } from "@/lib/db";
import { settingTag } from "@/lib/settings/store";
import { NEWSLETTER_KEY, addSubscriber, markUnsubscribed, parseSubscribers, type AddResult, type Subscriber } from "./subscribers-core";

export { NEWSLETTER_KEY } from "./subscribers-core";
export type { Subscriber } from "./subscribers-core";

export async function listSubscribers(): Promise<Subscriber[]> {
  try {
    const row = await db.storeSetting.findUnique({ where: { key: NEWSLETTER_KEY } });
    return row ? parseSubscribers(row.value) : [];
  } catch {
    return [];
  }
}

/** Read-modify-write under a row lock so concurrent signups never lose each other's entries. */
async function mutate<T>(fn: (list: Subscriber[]) => { list: Subscriber[]; result: T; write: boolean }): Promise<T> {
  return db.$transaction(async (tx) => {
    await tx.$executeRaw(Prisma.sql`INSERT INTO "StoreSetting" ("key", "value", "updatedAt") VALUES (${NEWSLETTER_KEY}, '[]'::jsonb, NOW()) ON CONFLICT ("key") DO NOTHING`);
    const rows = await tx.$queryRaw<{ value: unknown }[]>(Prisma.sql`SELECT "value" FROM "StoreSetting" WHERE "key" = ${NEWSLETTER_KEY} FOR UPDATE`);
    const out = fn(parseSubscribers(rows[0]?.value));
    if (out.write) {
      await tx.storeSetting.update({ where: { key: NEWSLETTER_KEY }, data: { value: out.list as unknown as Prisma.InputJsonValue } });
    }
    return out.result;
  });
}

export async function subscribeEmail(email: string, source: string, now = new Date()): Promise<AddResult["reason"] | "ok"> {
  const r = await mutate((list) => {
    const a = addSubscriber(list, email, source, now);
    return { list: a.list, result: a.added ? ("ok" as const) : a.reason, write: a.added };
  });
  if (r === "ok") revalidateTag(settingTag(NEWSLETTER_KEY), "max");
  return r;
}

export async function unsubscribeSubscriber(email: string): Promise<boolean> {
  const changed = await mutate((list) => {
    const m = markUnsubscribed(list, email);
    return { list: m.list, result: m.changed, write: m.changed };
  });
  return changed;
}

export async function removeSubscribers(emails: string[]): Promise<number> {
  const drop = new Set(emails.map((e) => e.trim().toLowerCase()));
  const n = await mutate((list) => {
    const next = list.filter((s) => !drop.has(s.email.toLowerCase()));
    return { list: next, result: list.length - next.length, write: next.length !== list.length };
  });
  return n;
}
