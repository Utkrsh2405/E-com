import { z } from "zod";
import { db } from "@/lib/db";
import { audit, requirePermission } from "@/lib/guard";
import { limitBy } from "@/lib/rate-limit";
import { toCsv } from "@/lib/discounts/csv";
import { discountStatus } from "@/lib/discounts/schema";
import { giftCardStatus } from "@/lib/gift-cards";
import type { PermissionKey } from "@/lib/rbac";

const idList = z.array(z.string().regex(/^[A-Za-z0-9_-]{8,64}$/)).max(200);
const q = z.object({
  kind: z.enum(["discounts", "batch", "redemptions", "gift-cards", "gift-card-ledger"]),
  batchId: z.string().regex(/^[A-Za-z0-9_-]{8,64}$/).optional(),
  id: z.string().regex(/^[A-Za-z0-9_-]{8,64}$/).optional(),
});

function csv(name: string, body: string) {
  return new Response(body, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${name}"`,
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
const rup = (p: number) => (p / 100).toFixed(2);

export async function GET(req: Request) {
  const u = new URL(req.url);
  const p = q.safeParse({
    kind: u.searchParams.get("kind"),
    batchId: u.searchParams.get("batchId") ?? undefined,
    id: u.searchParams.get("id") ?? undefined,
  });
  if (!p.success) return new Response("Bad request", { status: 400 });
  const perm: PermissionKey = p.data.kind.startsWith("gift") ? "gift-cards:manage" : "discounts:manage";
  let user;
  try {
    user = await requirePermission(perm);
  } catch {
    return new Response("Forbidden", { status: 403 });
  }
  if (!(await limitBy("discount-export", user.id, 20, 300))) return new Response("Too many exports", { status: 429 });
  const stamp = new Date().toISOString().slice(0, 10);

  if (p.data.kind === "discounts" || p.data.kind === "batch") {
    const ids = idList.safeParse((u.searchParams.get("ids") ?? "").split(",").filter(Boolean));
    if (!ids.success) return new Response("Bad ids", { status: 400 });
    const where = p.data.kind === "batch" ? { batchId: p.data.batchId ?? "-" } : ids.data.length ? { id: { in: ids.data } } : { batchId: null };
    const rows = await db.discount.findMany({ where, orderBy: { createdAt: "desc" }, take: 10000 });
    await audit(user.id, "discount.export", undefined, { kind: p.data.kind, count: rows.length });
    return csv(`discounts-${stamp}.csv`, toCsv(
      ["code", "title", "method", "type", "value", "scope", "status", "used", "usage_limit", "per_customer", "min_subtotal", "starts_at", "ends_at", "batch_id"],
      rows.map((d) => [d.code, d.title, d.method, d.type, d.type === "PERCENTAGE" ? `${d.valueBp / 100}%` : d.type === "FIXED_AMOUNT" ? rup(d.valueBp) : "", d.scope, discountStatus(d), d.usedCount, d.usageLimit, d.perCustomerLimit, d.minSubtotalPaise != null ? rup(d.minSubtotalPaise) : "", d.startsAt, d.endsAt, d.batchId]),
    ));
  }
  if (p.data.kind === "redemptions") {
    if (!p.data.id) return new Response("Missing id", { status: 400 });
    const rows = await db.discountRedemption.findMany({
      where: p.data.id.length ? { discountId: p.data.id } : {}, orderBy: { createdAt: "desc" }, take: 20000,
      include: { discount: { select: { code: true, title: true } }, order: { select: { number: true } } },
    });
    return csv(`redemptions-${stamp}.csv`, toCsv(["date", "code", "title", "order", "customer", "discount"], rows.map((r) => [r.createdAt, r.discount.code, r.discount.title, r.order?.number, r.customerEmail, rup(r.amountPaise)])));
  }
  if (p.data.kind === "gift-card-ledger") {
    if (!p.data.id) return new Response("Missing id", { status: 400 });
    const rows = await db.giftCardTxn.findMany({ where: { giftCardId: p.data.id }, orderBy: { createdAt: "asc" }, take: 20000 });
    return csv(`gift-card-ledger-${stamp}.csv`, toCsv(["date", "change", "order_id", "note"], rows.map((t) => [t.createdAt, rup(t.deltaPaise), t.orderId, t.note])));
  }
  const cards = await db.giftCard.findMany({ orderBy: { createdAt: "desc" }, take: 20000 });
  await audit(user.id, "giftcard.export", undefined, { count: cards.length });
  return csv(`gift-cards-${stamp}.csv`, toCsv(
    ["code", "currency", "initial", "balance", "status", "recipient", "expires_at", "created_at"],
    cards.map((c) => [c.code, c.currency, rup(c.initialPaise), rup(c.balancePaise), giftCardStatus(c), c.recipientEmail, c.expiresAt, c.createdAt]),
  ));
}
