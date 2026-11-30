import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { audit, ForbiddenError, requirePermission } from "@/lib/guard";
import { limitBy } from "@/lib/rate-limit";
import { getStoreProfile } from "@/lib/orders/store-profile";
import { PRINT_CSP, renderPrintDocument, type PrintOrder } from "@/lib/orders/print";

export async function GET(req: Request) {
  let user;
  try {
    user = await requirePermission("orders:read");
    // Slips/invoices contain addresses and emails.
    if (!user.permissions.includes("customers:read")) throw new ForbiddenError("Missing customers:read");
  } catch (e) {
    return new NextResponse(e instanceof ForbiddenError ? "Forbidden" : "Error", { status: 403 });
  }
  if (!(await limitBy("order-print", user.id, 30, 600))) return new NextResponse("Too many requests", { status: 429 });
  const url = new URL(req.url);
  const kind = url.searchParams.get("type") === "invoice" ? "invoice" : "slip";
  const ids = [...new Set(url.searchParams.getAll("ids"))].filter((i) => /^[A-Za-z0-9_-]{1,64}$/.test(i)).slice(0, 100);
  if (ids.length === 0) return new NextResponse("Select at least one order", { status: 400 });

  const [rows, store] = await Promise.all([
    db.order.findMany({
      where: { id: { in: ids } },
      orderBy: { number: "asc" },
      select: {
        number: true, createdAt: true, currency: true, status: true, paymentMethod: true, subtotalPaise: true, discountPaise: true, discountCodes: true, shippingPaise: true,
        taxPaise: true, giftCardPaise: true, totalPaise: true, shippingRateName: true, customerNote: true, shippingAddress: true, utm: true,
        items: { select: { title: true, sku: true, quantity: true, pricePaise: true } },
        customer: { select: { name: true, email: true } },
      },
    }),
    getStoreProfile(),
  ]);
  const orders: PrintOrder[] = rows.map((r) => {
    const draft = (r.utm as { draft?: { customLines?: { title: string; quantity: number; unitPaise: number }[] } } | null)?.draft;
    return {
      ...r,
      address: r.shippingAddress && typeof r.shippingAddress === "object" ? (r.shippingAddress as Record<string, unknown>) : null,
      customLines: Array.isArray(draft?.customLines) ? draft.customLines.filter((c) => typeof c.title === "string" && Number.isInteger(c.quantity) && Number.isInteger(c.unitPaise)) : [],
    };
  });
  await audit(user.id, "order.print", undefined, { kind, count: orders.length });
  return new NextResponse(renderPrintDocument(orders, kind, store), {
    headers: { "content-type": "text/html; charset=utf-8", "content-security-policy": PRINT_CSP, "x-content-type-options": "nosniff", "cache-control": "no-store", "referrer-policy": "no-referrer" },
  });
}
