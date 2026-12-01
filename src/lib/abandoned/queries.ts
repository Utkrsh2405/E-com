import { z } from "zod";
import { db } from "@/lib/db";
import { Prisma } from "@/generated/prisma/client";
import { DAY, HOUR, nextDueAt } from "./schedule";
import { formatMinor } from "./engine";

export const STATUSES = ["OPEN", "RECOVERED", "EXPIRED", "UNSUBSCRIBED"] as const;
export const AGES = { "1h": HOUR, "24h": 24 * HOUR, "7d": 7 * DAY, "30d": 30 * DAY } as const;
export const PAGE_SIZE = 25;

export const filtersSchema = z.object({
  status: z.enum(STATUSES).optional().catch(undefined),
  q: z.string().trim().max(120).optional().catch(undefined),
  age: z.enum(["1h", "24h", "7d", "30d"]).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10_000).catch(1).default(1),
});
export type Filters = z.infer<typeof filtersSchema>;

export function buildWhere(f: Filters, now = new Date()): Prisma.AbandonedCheckoutWhereInput {
  const and: Prisma.AbandonedCheckoutWhereInput[] = [];
  if (f.status) and.push({ status: f.status });
  if (f.q) and.push({ email: { contains: f.q, mode: "insensitive" } });
  if (f.age) and.push({ lastActivityAt: { lte: new Date(now.getTime() - AGES[f.age]) } });
  return and.length ? { AND: and } : {};
}

export type CheckoutView = {
  id: string;
  email: string;
  status: string;
  totalPaise: number;
  totalText: string;
  currency: string;
  items: { title: string; qty: number }[];
  itemCount: number;
  emailsSent: number;
  lastEmailAt: string | null;
  lastActivityAt: string;
  createdAt: string;
  recoveredOrderId: string | null;
  nextDueAt: string | null;
};

const itemsShape = z.array(z.object({ variantId: z.string(), quantity: z.number().int() })).catch([]);

export async function listCheckouts(f: Filters): Promise<{ rows: CheckoutView[]; total: number; pages: number }> {
  const where = buildWhere(f);
  const [total, rows] = await Promise.all([
    db.abandonedCheckout.count({ where }),
    db.abandonedCheckout.findMany({ where, orderBy: { lastActivityAt: "desc" }, skip: (f.page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
  ]);
  const parsed = rows.map((r) => ({ r, items: itemsShape.parse(r.items) }));
  const ids = [...new Set(parsed.flatMap((p) => p.items.map((i) => i.variantId)))];
  const variants = ids.length
    ? await db.productVariant.findMany({ where: { id: { in: ids } }, select: { id: true, title: true, product: { select: { title: true } } } })
    : [];
  const byId = new Map(variants.map((v) => [v.id, v.title ? `${v.product.title} - ${v.title}` : v.product.title]));
  return {
    total,
    pages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    rows: parsed.map(({ r, items }) => {
      const due = nextDueAt(r);
      return {
        id: r.id,
        email: r.email,
        status: r.status,
        totalPaise: r.totalPaise,
        totalText: formatMinor(r.totalPaise, r.currency),
        currency: r.currency,
        items: items.map((i) => ({ title: byId.get(i.variantId) ?? "Removed product", qty: i.quantity })),
        itemCount: items.reduce((s, i) => s + i.quantity, 0),
        emailsSent: r.emailsSent,
        lastEmailAt: r.lastEmailAt?.toISOString() ?? null,
        lastActivityAt: r.lastActivityAt.toISOString(),
        createdAt: r.createdAt.toISOString(),
        recoveredOrderId: r.recoveredOrderId,
        nextDueAt: due ? due.toISOString() : null,
      };
    }),
  };
}

const sumText = (rows: { currency: string; _sum: { totalPaise: number | null } }[]) =>
  rows.length === 0 ? formatMinor(0, "INR") : rows.map((r) => formatMinor(r._sum.totalPaise ?? 0, r.currency)).join(" + ");

/** 30-day KPIs. Values are grouped by currency (no FX guessing). */
export async function getKpis(now = new Date()) {
  const since = new Date(now.getTime() - 30 * DAY);
  const [open, recovered, created, recoveredCount] = await Promise.all([
    db.abandonedCheckout.groupBy({ by: ["currency"], where: { status: "OPEN" }, _sum: { totalPaise: true } }),
    db.abandonedCheckout.groupBy({ by: ["currency"], where: { status: "RECOVERED", createdAt: { gte: since } }, _sum: { totalPaise: true } }),
    db.abandonedCheckout.count({ where: { createdAt: { gte: since } } }),
    db.abandonedCheckout.count({ where: { status: "RECOVERED", createdAt: { gte: since } } }),
  ]);
  const openCount = await db.abandonedCheckout.count({ where: { status: "OPEN" } });
  return {
    openCount,
    abandonedValue: sumText(open),
    recoveredRevenue: sumText(recovered),
    recoveryRatePct: created === 0 ? 0 : Math.round((recoveredCount / created) * 1000) / 10,
    created,
    recoveredCount,
  };
}
