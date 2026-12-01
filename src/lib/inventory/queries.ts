import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { getSetting } from "@/lib/settings/store";
import { parseLowStock, type InventoryParams } from "./params";

export const getLowStockThreshold = () => getSetting("checkout-config", parseLowStock, 5);

export function inventoryWhere(p: Pick<InventoryParams, "q" | "view">, low: number): Prisma.ProductVariantWhereInput {
  const and: Prisma.ProductVariantWhereInput[] = [];
  if (p.q) {
    const c = { contains: p.q, mode: "insensitive" as const };
    and.push({ OR: [{ sku: c }, { barcode: c }, { title: c }, { product: { title: c } }, { product: { pid: c } }] });
  }
  switch (p.view) {
    case "low": and.push({ stock: { gt: 0, lte: low }, product: { trackInventory: true } }); break;
    case "out": and.push({ stock: { lte: 0 }, product: { trackInventory: true } }); break;
    case "tracked": and.push({ product: { trackInventory: true } }); break;
    case "untracked": and.push({ product: { trackInventory: false } }); break;
    case "backorder": and.push({ allowBackorder: true }); break;
  }
  return and.length ? { AND: and } : {};
}

export async function listInventory(p: InventoryParams, low: number) {
  const where = inventoryWhere(p, low);
  const [total, rows] = await Promise.all([
    db.productVariant.count({ where }),
    db.productVariant.findMany({
      where,
      orderBy: [{ product: { title: "asc" } }, { position: "asc" }, { id: "asc" }],
      skip: (p.page - 1) * p.size,
      take: p.size,
      select: {
        id: true, sku: true, barcode: true, title: true, stock: true, allowBackorder: true, costPaise: true, pricePaise: true,
        product: { select: { id: true, title: true, status: true, trackInventory: true } },
      },
    }),
  ]);
  return { total, rows };
}

/** Summary cards: counts + stock valuation (cost x qty, tracked & positive stock only; also retail value). */
export async function inventorySummary(low: number) {
  const [counts, val] = await Promise.all([
    Promise.all([
      db.productVariant.count({ where: { stock: { gt: 0, lte: low }, product: { trackInventory: true } } }),
      db.productVariant.count({ where: { stock: { lte: 0 }, product: { trackInventory: true } } }),
      db.productVariant.count(),
    ]),
    db.$queryRaw<{ cost: bigint | null; retail: bigint | null; units: bigint | null; missing: bigint }[]>(Prisma.sql`
      SELECT
        SUM(v."stock"::bigint * COALESCE(v."costPaise", 0)) AS cost,
        SUM(v."stock"::bigint * v."pricePaise") AS retail,
        SUM(v."stock"::bigint) AS units,
        COUNT(*) FILTER (WHERE v."costPaise" IS NULL) AS missing
      FROM "ProductVariant" v JOIN "Product" p ON p."id" = v."productId"
      WHERE v."stock" > 0 AND p."trackInventory" = true`),
  ]);
  const r = val[0];
  return {
    lowCount: counts[0],
    outCount: counts[1],
    variantCount: counts[2],
    costPaise: Number(r?.cost ?? 0),
    retailPaise: Number(r?.retail ?? 0),
    units: Number(r?.units ?? 0),
    missingCost: Number(r?.missing ?? 0),
  };
}

export async function variantHistory(variantId: string, take = 50) {
  const logs = await db.inventoryLog.findMany({ where: { variantId }, orderBy: { createdAt: "desc" }, take });
  const userIds = [...new Set(logs.map((l) => l.userId).filter((x): x is string => !!x))];
  const users = userIds.length ? await db.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true, email: true } }) : [];
  const byId = new Map(users.map((u) => [u.id, u.name || u.email]));
  return logs.map((l) => ({
    id: l.id,
    at: l.createdAt.toISOString(),
    delta: l.delta,
    after: l.stockAfter,
    reason: l.reason,
    note: l.note,
    by: l.userId ? byId.get(l.userId) ?? "Unknown user" : "System",
  }));
}
