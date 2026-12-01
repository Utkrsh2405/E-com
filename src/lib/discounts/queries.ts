import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { discountStatus, type DiscountStatus } from "./schema";

export const PAGE_SIZE = 25;

export type ListFilters = { q?: string; type?: string; method?: string; status?: string; batchId?: string; page?: number };

export async function listDiscounts(f: ListFilters) {
  const where: Prisma.DiscountWhereInput = {};
  if (f.batchId) where.batchId = f.batchId;
  else where.batchId = null; // batch codes live under /admin/discounts/batches
  if (f.q) where.OR = [{ title: { contains: f.q, mode: "insensitive" } }, { code: { contains: f.q.toUpperCase() } }];
  if (f.type && ["PERCENTAGE", "FIXED_AMOUNT", "FREE_SHIPPING", "BUY_X_GET_Y"].includes(f.type)) where.type = f.type as never;
  if (f.method === "CODE" || f.method === "AUTOMATIC") where.method = f.method;
  const rows = await db.discount.findMany({ where, orderBy: { createdAt: "desc" }, take: 1000 });
  const now = new Date();
  const withStatus = rows.map((d) => ({ ...d, status: discountStatus(d, now) as DiscountStatus }));
  const filtered = f.status ? withStatus.filter((d) => d.status === f.status) : withStatus;
  const page = Math.max(1, f.page ?? 1);
  return { items: filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), total: filtered.length, page, pages: Math.max(1, Math.ceil(filtered.length / PAGE_SIZE)) };
}

export async function discountStats(id: string) {
  const [agg, recent, top] = await Promise.all([
    db.discountRedemption.aggregate({ where: { discountId: id }, _count: { _all: true }, _sum: { amountPaise: true } }),
    db.discountRedemption.findMany({
      where: { discountId: id }, orderBy: { createdAt: "desc" }, take: 25,
      include: { order: { select: { id: true, number: true, totalPaise: true, currency: true, status: true } } },
    }),
    db.discountRedemption.groupBy({
      by: ["customerEmail"], where: { discountId: id, customerEmail: { not: null } },
      _count: { _all: true }, _sum: { amountPaise: true }, orderBy: { _sum: { amountPaise: "desc" } }, take: 5,
    }),
  ]);
  const orderIds = (await db.discountRedemption.findMany({ where: { discountId: id, orderId: { not: null } }, select: { orderId: true }, take: 5000 })).map((r) => r.orderId!);
  const rev = orderIds.length ? await db.order.aggregate({ where: { id: { in: orderIds } }, _sum: { totalPaise: true } }) : null;
  return { count: agg._count._all, discountPaise: agg._sum.amountPaise ?? 0, revenuePaise: rev?._sum.totalPaise ?? 0, recent, top };
}

export async function listBatches() {
  const groups = await db.discount.groupBy({
    by: ["batchId"], where: { batchId: { not: null } },
    _count: { _all: true }, _sum: { usedCount: true }, _min: { createdAt: true, title: true }, orderBy: { _min: { createdAt: "desc" } }, take: 200,
  });
  return groups.map((g) => ({ batchId: g.batchId!, codes: g._count._all, used: g._sum.usedCount ?? 0, createdAt: g._min.createdAt!, title: g._min.title ?? "" }));
}

export async function getBatch(batchId: string, page = 1) {
  const where = { batchId };
  const [total, active, used, items, sample] = await Promise.all([
    db.discount.count({ where }),
    db.discount.count({ where: { ...where, isActive: true } }),
    db.discount.count({ where: { ...where, usedCount: { gt: 0 } } }),
    db.discount.findMany({ where, orderBy: { code: "asc" }, skip: (page - 1) * 100, take: 100 }),
    db.discount.findFirst({ where }),
  ]);
  return { total, active, used, items, sample, pages: Math.max(1, Math.ceil(total / 100)) };
}

export async function searchProducts(q: string) {
  return db.product.findMany({
    where: q ? { OR: [{ title: { contains: q, mode: "insensitive" } }, { slug: { contains: q, mode: "insensitive" } }] } : {},
    select: { id: true, title: true }, orderBy: { updatedAt: "desc" }, take: 20,
  });
}
export async function searchCollections(q: string) {
  return db.collection.findMany({
    where: q ? { title: { contains: q, mode: "insensitive" } } : {},
    select: { id: true, title: true }, orderBy: { title: "asc" }, take: 20,
  });
}
export async function labelsFor(productIds: string[], collectionIds: string[]) {
  const [p, c] = await Promise.all([
    productIds.length ? db.product.findMany({ where: { id: { in: productIds } }, select: { id: true, title: true } }) : [],
    collectionIds.length ? db.collection.findMany({ where: { id: { in: collectionIds } }, select: { id: true, title: true } }) : [],
  ]);
  return { products: p, collections: c };
}

export async function listGiftCards(q: string, status: string, page = 1) {
  const and: Prisma.GiftCardWhereInput[] = [];
  if (q) and.push({ OR: [{ code: { contains: q.toUpperCase().replace(/s/g, "") } }, { recipientEmail: { contains: q, mode: "insensitive" } }] });
  const now = new Date();
  if (status === "disabled") and.push({ isActive: false });
  else if (status === "active") and.push({ isActive: true, balancePaise: { gt: 0 } }, { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] });
  else if (status === "expired") and.push({ isActive: true, expiresAt: { lte: now } });
  else if (status === "depleted") and.push({ isActive: true, balancePaise: { lte: 0 } });
  const where: Prisma.GiftCardWhereInput = and.length ? { AND: and } : {};
  const [items, total, sums] = await Promise.all([
    db.giftCard.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
    db.giftCard.count({ where }),
    db.giftCard.aggregate({ where: { isActive: true }, _sum: { balancePaise: true, initialPaise: true }, _count: { _all: true } }),
  ]);
  return { items, total, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)), outstandingPaise: sums._sum.balancePaise ?? 0, issuedPaise: sums._sum.initialPaise ?? 0, cards: sums._count._all };
}
