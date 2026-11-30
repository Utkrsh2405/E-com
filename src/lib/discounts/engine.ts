import { db } from "@/lib/db";
import { Prisma } from "@/generated/prisma/client";
import type { Discount } from "@/generated/prisma/client";
import { normalizeCode } from "./code";
import { evaluateRules } from "./core";
import { DiscountLimitError } from "./types";
import type { DiscountConfig, DiscountRule, EvalInput, EvalResult } from "./types";

export { DiscountLimitError } from "./types";
export type { EvalInput as EvaluateInput, EvalResult as EvaluateResult } from "./types";

export function toRule(d: Discount): DiscountRule {
  const cfg = d.config && typeof d.config === "object" && !Array.isArray(d.config) ? (d.config as DiscountConfig) : null;
  return {
    id: d.id, title: d.title, method: d.method, code: d.code, type: d.type, valueBp: d.valueBp, scope: d.scope,
    productIds: d.productIds, collectionIds: d.collectionIds, minSubtotalPaise: d.minSubtotalPaise,
    minQuantity: d.minQuantity, maxDiscountPaise: d.maxDiscountPaise, usageLimit: d.usageLimit,
    perCustomerLimit: d.perCustomerLimit, usedCount: d.usedCount, customerEmails: d.customerEmails,
    customerTags: d.customerTags, countries: d.countries, firstOrderOnly: d.firstOrderOnly,
    combinesWithOrder: d.combinesWithOrder, combinesWithProduct: d.combinesWithProduct,
    combinesWithShip: d.combinesWithShip, config: cfg, startsAt: d.startsAt, endsAt: d.endsAt, isActive: d.isActive,
  };
}

/** Scales base-currency money fields of a rule into the order currency (FIXED_AMOUNT values are money, others are bp). */
export function scaleRule(r: DiscountRule, scale: number): DiscountRule {
  if (!Number.isFinite(scale) || scale <= 0 || scale === 1) return r;
  const m = (n: number) => Math.round(n * scale);
  const mn = (n: number | null) => (n == null ? null : m(n));
  const fixed = r.type === "FIXED_AMOUNT";
  return {
    ...r,
    valueBp: fixed ? m(r.valueBp) : r.valueBp,
    minSubtotalPaise: mn(r.minSubtotalPaise),
    maxDiscountPaise: mn(r.maxDiscountPaise),
    config: r.config?.tiers
      ? { ...r.config, tiers: r.config.tiers.map((t) => ({ minSubtotalPaise: m(t.minSubtotalPaise), valueBp: fixed ? m(t.valueBp) : t.valueBp })) }
      : r.config,
  };
}

const lc = (s?: string | null) => (s ?? "").trim().toLowerCase();

/**
 * Evaluates automatic discounts plus the typed codes against server-recomputed cart lines.
 * Never trust client-supplied prices: callers must build `lines` from DB prices.
 */
export async function evaluateDiscounts(input: EvalInput): Promise<EvalResult> {
  const codes = [...new Set(input.codes.map(normalizeCode).filter(Boolean))].slice(0, 10);
  const rows = await db.discount.findMany({
    where: { isActive: true, OR: [{ method: "AUTOMATIC" }, ...(codes.length ? [{ method: "CODE" as const, code: { in: codes } }] : [])] },
    take: 200,
  });
  const rules = rows.map((d) => scaleRule(toRule(d), input.moneyScale ?? 1));
  const email = lc(input.customerEmail);
  const customerUsage: Record<string, number> = {};
  if (email && rules.some((r) => r.perCustomerLimit != null)) {
    const groups = await db.discountRedemption.groupBy({
      by: ["discountId"],
      where: { customerEmail: email, discountId: { in: rules.filter((r) => r.perCustomerLimit != null).map((r) => r.id) } },
      _count: { _all: true },
    });
    for (const g of groups) customerUsage[g.discountId] = g._count._all;
  }
  return evaluateRules(rules, { ...input, codes, customerEmail: email || null }, { customerUsage });
}

/**
 * Records redemptions inside the order transaction. Usage limits are enforced atomically with a conditional
 * UPDATE (usedCount < usageLimit); the per-customer limit is serialized with a transaction-scoped advisory lock.
 * Throws DiscountLimitError (caller should abort the order transaction).
 */
export async function redeemDiscounts(
  tx: Prisma.TransactionClient,
  args: { orderId: string; customerEmail?: string | null; applied: { discountId: string; amountPaise: number }[] },
): Promise<void> {
  const email = lc(args.customerEmail) || null;
  const ids = [...new Set(args.applied.map((a) => a.discountId))].sort();
  if (!ids.length) return;
  const rows = await tx.discount.findMany({ where: { id: { in: ids } }, select: { id: true, perCustomerLimit: true, usageLimit: true, title: true } });
  const byId = new Map(rows.map((r) => [r.id, r]));
  const ordered = [...args.applied].sort((x, y) => (x.discountId < y.discountId ? -1 : x.discountId > y.discountId ? 1 : 0));
  for (const a of ordered) {
    const d = byId.get(a.discountId);
    if (!d) throw new DiscountLimitError("Discount no longer exists");
    if (d.perCustomerLimit != null) {
      if (!email) throw new DiscountLimitError("An email address is required to use this discount");
      await tx.$executeRaw(Prisma.sql`SELECT pg_advisory_xact_lock(hashtext(${`discount:${d.id}:${email}`}))`);
      const used = await tx.discountRedemption.count({ where: { discountId: d.id, customerEmail: email } });
      if (used >= d.perCustomerLimit) throw new DiscountLimitError(`You have already used "${d.title}" the maximum number of times`);
    }
    const n = await tx.$executeRaw(Prisma.sql`
      UPDATE "Discount" SET "usedCount" = "usedCount" + 1
      WHERE "id" = ${d.id} AND "isActive" = true AND ("usageLimit" IS NULL OR "usedCount" < "usageLimit")`);
    if (n !== 1) throw new DiscountLimitError(`"${d.title}" has reached its usage limit`);
    await tx.discountRedemption.create({
      data: { discountId: d.id, orderId: args.orderId, customerEmail: email, amountPaise: Math.max(0, Math.trunc(a.amountPaise)) },
    });
  }
}
