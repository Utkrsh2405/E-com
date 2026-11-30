import { db } from "@/lib/db";
import { Prisma } from "@/generated/prisma/client";
import { generateGiftCardCode, normalizeGiftCardCode } from "@/lib/discounts/code";
import { escapeHtml } from "@/lib/mail/templates";
import { sendMail } from "@/lib/mail";

export { generateGiftCardCode, normalizeGiftCardCode } from "@/lib/discounts/code";

export type GiftCardStatus = "active" | "disabled" | "expired" | "depleted";

export function giftCardStatus(c: { isActive: boolean; balancePaise: number; expiresAt: Date | null }, now = new Date()): GiftCardStatus {
  if (!c.isActive) return "disabled";
  if (c.expiresAt && c.expiresAt <= now) return "expired";
  if (c.balancePaise <= 0) return "depleted";
  return "active";
}

/** Looks up a card by user-typed code. Returns null for unknown codes (does not reveal why). */
export async function getGiftCard(code: string) {
  const norm = normalizeGiftCardCode(code);
  if (!norm) return null;
  return db.giftCard.findUnique({ where: { code: norm } });
}

/**
 * Atomically redeems up to `maxPaise` from a card inside the caller's transaction.
 * Row-locks the card, so concurrent checkouts can never overspend the balance. Partial redemption supported.
 */
export async function redeemGiftCard(
  tx: Prisma.TransactionClient,
  args: { code: string; maxPaise: number; orderId: string; currency?: string },
): Promise<{ appliedPaise: number; giftCardId?: string }> {
  const norm = normalizeGiftCardCode(args.code);
  const max = Math.trunc(args.maxPaise);
  if (!norm || max <= 0) return { appliedPaise: 0 };
  const rows = await tx.$queryRaw<{ id: string; balancePaise: number; isActive: boolean; expiresAt: Date | null; currency: string }[]>(
    Prisma.sql`SELECT "id","balancePaise","isActive","expiresAt","currency" FROM "GiftCard" WHERE "code" = ${norm} FOR UPDATE`,
  );
  const card = rows[0];
  if (!card || giftCardStatus(card) !== "active") return { appliedPaise: 0 };
  if (args.currency && card.currency !== args.currency) return { appliedPaise: 0 };
  const applied = Math.min(max, card.balancePaise);
  const n = await tx.$executeRaw(Prisma.sql`
    UPDATE "GiftCard" SET "balancePaise" = "balancePaise" - ${applied}
    WHERE "id" = ${card.id} AND "balancePaise" >= ${applied} AND "isActive" = true`);
  if (n !== 1) return { appliedPaise: 0 };
  await tx.giftCardTxn.create({ data: { giftCardId: card.id, deltaPaise: -applied, orderId: args.orderId, note: "Redeemed at checkout" } });
  return { appliedPaise: applied, giftCardId: card.id };
}

/** Restores balance (e.g. order cancelled / refunded). Capped so the balance never exceeds the initial value. */
export async function refundToGiftCard(tx: Prisma.TransactionClient, giftCardId: string, paise: number, orderId?: string) {
  const amt = Math.trunc(paise);
  if (amt <= 0) return 0;
  const n = await tx.$executeRaw(Prisma.sql`
    UPDATE "GiftCard" SET "balancePaise" = LEAST("initialPaise", "balancePaise" + ${amt}) WHERE "id" = ${giftCardId}`);
  if (n === 1) await tx.giftCardTxn.create({ data: { giftCardId, deltaPaise: amt, orderId, note: "Refunded to card" } });
  return n;
}

/** Creates a card with a unique secure code and its opening ledger entry. Retries on the (astronomically rare) collision. */
export async function issueGiftCard(args: {
  amountPaise: number; currency?: string; recipientEmail?: string | null; note?: string | null; expiresAt?: Date | null;
}) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generateGiftCardCode();
    try {
      return await db.giftCard.create({
        data: {
          code, currency: args.currency ?? "INR", initialPaise: args.amountPaise, balancePaise: args.amountPaise,
          recipientEmail: args.recipientEmail ?? null, note: args.note ?? null, expiresAt: args.expiresAt ?? null,
          txns: { create: { deltaPaise: args.amountPaise, note: "Issued" } },
        },
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") continue;
      throw e;
    }
  }
  throw new Error("Could not generate a unique gift card code");
}

const fmt = (p: number, cur: string) => {
  try {
    return new Intl.NumberFormat("en-IN", { style: "currency", currency: cur }).format(p / 100);
  } catch {
    return `${(p / 100).toFixed(2)} ${cur}`;
  }
};

/** Emails the card to its recipient. Returns false when there is no recipient or mail fails. */
export async function sendGiftCardEmail(card: { code: string; balancePaise: number; currency: string; recipientEmail: string | null; note: string | null; expiresAt: Date | null }) {
  if (!card.recipientEmail) return false;
  const amount = fmt(card.balancePaise, card.currency);
  const exp = card.expiresAt ? ` Valid until ${card.expiresAt.toISOString().slice(0, 10)}.` : "";
  const text = `You have received a gift card worth ${amount}.\n\nCode: ${card.code}\n${card.note ? `\n${card.note}\n` : ""}\nEnter this code at checkout.${exp}`;
  const html = `<div style="font-family:system-ui,sans-serif;max-width:480px;margin:auto;padding:24px"><h2>You received a gift card</h2><p style="font-size:28px;margin:8px 0">${escapeHtml(amount)}</p><p style="font-family:monospace;font-size:20px;letter-spacing:2px;background:#f4f4f5;padding:12px;border-radius:8px;text-align:center">${escapeHtml(card.code)}</p>${card.note ? `<p>${escapeHtml(card.note)}</p>` : ""}<p style="color:#52525b">Enter this code at checkout.${escapeHtml(exp)}</p></div>`;
  const res = await sendMail({ to: card.recipientEmail, subject: "Your gift card", text, html });
  return res.ok;
}
