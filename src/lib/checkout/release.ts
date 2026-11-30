import { db } from "@/lib/db";
import { Prisma } from "@/generated/prisma/client";

/**
 * Gives back gift-card balance and discount usage held by an order whose payment could not even be started
 * (provider createPayment failed). Idempotent: GiftCardTxn rows for the order are reversed once (a reversal marker
 * row prevents repeats) and DiscountRedemption rows are deleted together with their usedCount decrement.
 * Stock is restored separately by orders/service.cancelAndRestock.
 */
export async function releaseOrderBenefits(orderId: string): Promise<void> {
  await db.$transaction(async (tx) => {
    const reds = (await tx.discountRedemption.findMany({ where: { orderId }, select: { id: true, discountId: true } })).sort((a, b) => (a.discountId < b.discountId ? -1 : 1));
    for (const r of reds) {
      const del = await tx.discountRedemption.deleteMany({ where: { id: r.id } });
      if (del.count === 1) await tx.discount.updateMany({ where: { id: r.discountId, usedCount: { gt: 0 } }, data: { usedCount: { decrement: 1 } } });
    }
    const txns = await tx.giftCardTxn.findMany({ where: { orderId, deltaPaise: { lt: 0 } }, orderBy: { giftCardId: "asc" } });
    for (const t of txns) {
      // Row-lock the card first: concurrent releases of the same order serialize here, so the reversal marker
      // check below always sees the winner's row (otherwise both would refund).
      await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "GiftCard" WHERE "id" = ${t.giftCardId} FOR UPDATE`);
      const reversed = await tx.giftCardTxn.findFirst({ where: { orderId, giftCardId: t.giftCardId, note: "checkout-release" } });
      if (reversed) continue;
      await tx.giftCard.update({ where: { id: t.giftCardId }, data: { balancePaise: { increment: -t.deltaPaise } } });
      await tx.giftCardTxn.create({ data: { giftCardId: t.giftCardId, deltaPaise: -t.deltaPaise, orderId, note: "checkout-release" } });
    }
  });
}
