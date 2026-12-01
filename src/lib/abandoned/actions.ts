"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit, requirePermission } from "@/lib/guard";
import { limitBy } from "@/lib/rate-limit";
import { setSetting } from "@/lib/settings/store";
import { ABANDONED_CONFIG_KEY, abandonedConfigSchema } from "./config";
import { CHECKOUT_SELECT, sendRecoveryFor } from "./engine";

export type ActionState = { ok?: string; error?: string } | undefined;

const ids = z.array(z.string().regex(/^[A-Za-z0-9_-]{8,64}$/)).min(1).max(100);
const done = () => revalidatePath("/admin/abandoned", "layout");

/** Send the next recovery email now (ignores delays and quiet hours, still honours status, consent and the 3-email cap). */
export async function sendRecoveryNow(idList: string[]): Promise<ActionState> {
  const user = await requirePermission("abandoned:manage");
  const p = ids.safeParse(idList);
  if (!p.success) return { error: "Select between 1 and 100 checkouts." };
  if (!(await limitBy("abandoned:manual", user.id, 200, 3600))) return { error: "Hourly send limit reached." };
  const rows = await db.abandonedCheckout.findMany({ where: { id: { in: p.data } }, select: CHECKOUT_SELECT });
  const tally: Record<string, number> = {};
  for (const row of rows) {
    const r = await sendRecoveryFor(row, { manual: true });
    const k = r.outcome === "sent" ? "sent" : (r.reason ?? r.outcome);
    tally[k] = (tally[k] ?? 0) + 1;
  }
  await audit(user.id, "abandoned.send", undefined, { requested: p.data.length, sent: tally.sent ?? 0 });
  done();
  const sent = tally.sent ?? 0;
  const skipped = rows.length - sent;
  if (sent === 0) return { error: `Nothing sent (${skipped} skipped: only open checkouts with fewer than 3 emails can be emailed).` };
  return { ok: `Sent ${sent} email${sent === 1 ? "" : "s"}${skipped ? `, skipped ${skipped}` : ""}.` };
}

export async function markExpired(idList: string[]): Promise<ActionState> {
  const user = await requirePermission("abandoned:manage");
  const p = ids.safeParse(idList);
  if (!p.success) return { error: "Select between 1 and 100 checkouts." };
  const r = await db.abandonedCheckout.updateMany({ where: { id: { in: p.data }, status: "OPEN" }, data: { status: "EXPIRED" } });
  await audit(user.id, "abandoned.expire", undefined, { count: r.count });
  done();
  return { ok: `Marked ${r.count} as expired.` };
}

export async function deleteCheckouts(idList: string[]): Promise<ActionState> {
  const user = await requirePermission("abandoned:manage");
  const p = ids.safeParse(idList);
  if (!p.success) return { error: "Select between 1 and 100 checkouts." };
  const r = await db.abandonedCheckout.deleteMany({ where: { id: { in: p.data } } });
  await audit(user.id, "abandoned.delete", undefined, { count: r.count });
  done();
  return { ok: `Deleted ${r.count} checkout${r.count === 1 ? "" : "s"}.` };
}

export async function saveAbandonedConfig(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requirePermission("abandoned:manage");
  const num = (k: string) => Number(formData.get(k));
  const p = abandonedConfigSchema.safeParse({
    enabled: formData.get("enabled") === "on",
    quietStartHour: num("quietStartHour"),
    quietEndHour: num("quietEndHour"),
    tzOffsetMinutes: num("tzOffsetMinutes"),
    incentiveEnabled: formData.get("incentiveEnabled") === "on",
    incentivePercent: num("incentivePercent"),
    incentiveValidDays: num("incentiveValidDays"),
    perEmailDailyCap: num("perEmailDailyCap"),
  });
  if (!p.success) return { error: "Check the values: hours 0-23, discount 1-50%, validity 1-14 days." };
  await setSetting(ABANDONED_CONFIG_KEY, p.data);
  await audit(user.id, "abandoned.config.update", { type: "StoreSetting", id: ABANDONED_CONFIG_KEY }, { incentive: p.data.incentiveEnabled, enabled: p.data.enabled });
  done();
  return { ok: "Recovery settings saved." };
}
