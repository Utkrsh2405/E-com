import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { audit, ForbiddenError, requirePermission } from "@/lib/guard";
import { limitBy } from "@/lib/rate-limit";
import { minorToMajorString } from "@/lib/markets/pricing";
import { orderWhere, parseOrderFilters } from "@/lib/orders/filters";
import { csvHeaders, toCsv } from "@/lib/orders/csv";

const MAX_ROWS = 20_000;

export async function GET(req: Request) {
  let user;
  try {
    user = await requirePermission("orders:read");
  } catch (e) {
    return new NextResponse(e instanceof ForbiddenError ? "Forbidden" : "Error", { status: 403 });
  }
  if (!(await limitBy("order-export", user.id, 10, 600))) return new NextResponse("Too many exports", { status: 429 });
  const canSeeCustomer = user.permissions.includes("customers:read");
  const url = new URL(req.url);
  const ids = url.searchParams.getAll("ids").filter((i) => /^[A-Za-z0-9_-]{1,64}$/.test(i)).slice(0, 500);
  const where = ids.length ? { id: { in: ids } } : orderWhere(parseOrderFilters(Object.fromEntries(url.searchParams)), { canSeeCustomer });

  const header = ["Order", "Date", "Status", "Payment method", "Currency", "Subtotal", "Discount", "Discount codes", "Shipping", "Tax", "Gift card", "Total", "Items", "Tags", "Source", ...(canSeeCustomer ? ["Customer", "Email"] : [])];
  const rows: unknown[][] = [];
  let cursor: string | undefined;
  while (rows.length < MAX_ROWS) {
    const batch = await db.order.findMany({
      where, orderBy: { id: "asc" }, take: 1000, ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
      select: {
        id: true, number: true, createdAt: true, status: true, paymentMethod: true, currency: true, subtotalPaise: true, discountPaise: true, discountCodes: true,
        shippingPaise: true, taxPaise: true, giftCardPaise: true, totalPaise: true, tags: true, source: true,
        items: { select: { sku: true, quantity: true } },
        ...(canSeeCustomer ? { customer: { select: { name: true, email: true } } } : {}),
      },
    });
    for (const o of batch) {
      const m = (n: number) => minorToMajorString(n, o.currency);
      rows.push([
        o.number, o.createdAt.toISOString(), o.status, o.paymentMethod ?? "", o.currency, m(o.subtotalPaise), m(o.discountPaise), o.discountCodes.join("|"), m(o.shippingPaise), m(o.taxPaise), m(o.giftCardPaise), m(o.totalPaise),
        o.items.map((i) => `${i.sku} x${i.quantity}`).join("; "), o.tags.join("|"), o.source,
        ...(canSeeCustomer ? [("customer" in o && o.customer?.name) || "", ("customer" in o && o.customer?.email) || ""] : []),
      ]);
    }
    if (batch.length < 1000) break;
    cursor = batch[batch.length - 1].id;
  }
  rows.sort((a, b) => Number(b[0]) - Number(a[0]));
  await audit(user.id, "order.export", undefined, { rows: rows.length });
  return new NextResponse(toCsv(header, rows), { headers: csvHeaders(`orders-${new Date().toISOString().slice(0, 10)}.csv`) });
}
