"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { Prisma } from "@/generated/prisma/client";
import { audit, requirePermission } from "@/lib/guard";
import { issueGiftCard, sendGiftCardEmail } from "@/lib/gift-cards";
import { limitBy } from "@/lib/rate-limit";
import { rupeesToPaise } from "./schema";

export type GiftState = { error?: string; ok?: string } | undefined;

const idSchema = z.string().regex(/^[A-Za-z0-9_-]{8,64}$/);
const EMAIL = /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/;
const done = () => revalidatePath("/admin/gift-cards", "layout");

const issueSchema = z.object({
  amount: z.string().trim(),
  quantity: z.coerce.number().int().min(1).max(500).default(1),
  recipientEmail: z.string().trim().max(200).default(""),
  note: z.string().trim().max(500).default(""),
  expiresAt: z.string().trim().max(10).default(""),
  send: z.string().optional(),
});

/** Issue one card (optionally emailed to a recipient) or up to 500 unassigned cards. */
export async function issueGiftCards(_prev: GiftState, formData: FormData): Promise<GiftState> {
  const user = await requirePermission("gift-cards:manage");
  if (!(await limitBy("giftcard-issue", user.id, 30, 3600))) return { error: "Too many issues. Try again later." };
  const p = issueSchema.safeParse(Object.fromEntries(formData));
  if (!p.success) return { error: "Check the form values" };
  const paise = rupeesToPaise(p.data.amount);
  if (!paise || paise < 100) return { error: "Enter an amount of at least 1.00" };
  if (p.data.recipientEmail && !EMAIL.test(p.data.recipientEmail)) return { error: "Recipient email looks invalid" };
  if (p.data.recipientEmail && p.data.quantity > 1) return { error: "Bulk issue cannot target one recipient. Set quantity to 1." };
  let expiresAt: Date | null = null;
  if (p.data.expiresAt) {
    expiresAt = new Date(`${p.data.expiresAt}T23:59:59Z`);
    if (Number.isNaN(expiresAt.getTime()) || expiresAt <= new Date()) return { error: "Expiry must be a future date" };
  }
  let emailed = false;
  for (let i = 0; i < p.data.quantity; i++) {
    const card = await issueGiftCard({ amountPaise: paise, recipientEmail: p.data.recipientEmail || null, note: p.data.note || null, expiresAt });
    if (p.data.recipientEmail && p.data.send) emailed = await sendGiftCardEmail(card);
  }
  await audit(user.id, "giftcard.issue", undefined, { count: p.data.quantity, amountPaise: paise, emailed });
  done();
  return { ok: `Issued ${p.data.quantity} gift card(s)${emailed ? " and emailed the recipient" : ""}.` };
}

export async function toggleGiftCard(formData: FormData): Promise<void> {
  const user = await requirePermission("gift-cards:manage");
  const id = idSchema.safeParse(String(formData.get("id") ?? ""));
  if (!id.success) return;
  const c = await db.giftCard.findUnique({ where: { id: id.data }, select: { isActive: true } });
  if (!c) return;
  await db.giftCard.update({ where: { id: id.data }, data: { isActive: !c.isActive } });
  await audit(user.id, c.isActive ? "giftcard.disable" : "giftcard.enable", { type: "GiftCard", id: id.data });
  done();
  redirect(`/admin/gift-cards/${id.data}`);
}

export async function adjustGiftCard(_prev: GiftState, formData: FormData): Promise<GiftState> {
  const user = await requirePermission("gift-cards:manage");
  const id = idSchema.safeParse(String(formData.get("id") ?? ""));
  const raw = String(formData.get("delta") ?? "").trim();
  const note = String(formData.get("note") ?? "").trim().slice(0, 300);
  const m = /^([+-]?)(\d{1,7}(?:\.\d{1,2})?)$/.exec(raw);
  if (!id.success || !m) return { error: "Enter an amount like 500 or -250.50" };
  const mag = rupeesToPaise(m[2]);
  if (!mag) return { error: "Amount must be greater than 0" };
  if (!note) return { error: "A reason is required for the ledger" };
  const delta = m[1] === "-" ? -mag : mag;
  const ok = await db.$transaction(async (tx) => {
    const n = await tx.$executeRaw(Prisma.sql`
      UPDATE "GiftCard" SET "balancePaise" = "balancePaise" + ${delta}
      WHERE "id" = ${id.data} AND "balancePaise" + ${delta} >= 0`);
    if (n !== 1) return false;
    await tx.giftCardTxn.create({ data: { giftCardId: id.data, deltaPaise: delta, note: `Adjustment: ${note}` } });
    return true;
  });
  if (!ok) return { error: "Adjustment would make the balance negative, or the card was not found" };
  await audit(user.id, "giftcard.adjust", { type: "GiftCard", id: id.data }, { deltaPaise: delta });
  done();
  return { ok: "Balance adjusted." };
}

export async function resendGiftCard(formData: FormData): Promise<void> {
  const user = await requirePermission("gift-cards:manage");
  const id = idSchema.safeParse(String(formData.get("id") ?? ""));
  if (!id.success) return;
  if (!(await limitBy("giftcard-resend", `${user.id}:${id.data}`, 5, 3600))) redirect(`/admin/gift-cards/${id.data}?notice=Too+many+resends`);
  const c = await db.giftCard.findUnique({ where: { id: id.data } });
  const sent = c ? await sendGiftCardEmail(c) : false;
  await audit(user.id, "giftcard.resend", { type: "GiftCard", id: id.data }, { sent });
  redirect(`/admin/gift-cards/${id.data}?notice=${sent ? "Email+sent" : "No+recipient+or+mail+failed"}`);
}
