import { db } from "@/lib/db";
import { ownedOrderWhere } from "./customer-scope";
import { getCustomerForUser } from "./data";

type U = { id: string; email: string; emailVerifiedAt: Date | null };

/** Own orders only: every query goes through ownedOrderWhere(customerId), never a bare id lookup. */
export async function listOwnOrders(user: U, page: number, take: number) {
  const customer = await getCustomerForUser(user);
  if (!customer) return { orders: [], total: 0, customer: null };
  const where = ownedOrderWhere(customer.id);
  const [orders, total] = await Promise.all([
    db.order.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * take,
      take,
      select: { id: true, number: true, status: true, totalPaise: true, createdAt: true, _count: { select: { items: true, shipments: true } } },
    }),
    db.order.count({ where }),
  ]);
  return { orders, total, customer };
}

export async function getOwnOrder(user: U, orderId: string) {
  const customer = await getCustomerForUser(user);
  if (!customer) return null;
  return db.order.findFirst({
    where: ownedOrderWhere(customer.id, orderId), // wrong owner => null => 404, indistinguishable from a missing order
    select: {
      id: true, number: true, status: true, subtotalPaise: true, shippingPaise: true, taxPaise: true, totalPaise: true,
      paymentMethod: true, shippingAddress: true, createdAt: true,
      items: { select: { id: true, title: true, sku: true, quantity: true, pricePaise: true } },
      shipments: { select: { id: true, courier: true, awb: true, status: true, trackingEvents: true, createdAt: true }, orderBy: { createdAt: "asc" } },
    },
  });
}

/** Render a free-form JSON shipping address as plain text lines (never HTML). */
export function addressLines(a: unknown): string[] {
  if (!a || typeof a !== "object") return [];
  const o = a as Record<string, unknown>;
  const s = (k: string) => (typeof o[k] === "string" ? (o[k] as string).slice(0, 200) : "");
  return [s("name"), s("line1"), s("line2"), [s("city"), s("state"), s("postalCode")].filter(Boolean).join(", "), s("country")].filter(Boolean);
}

export function trackingEvents(v: unknown): { label: string; at: string }[] {
  if (!Array.isArray(v)) return [];
  return v.slice(0, 20).flatMap((e) => {
    if (!e || typeof e !== "object") return [];
    const o = e as Record<string, unknown>;
    const label = [o.status, o.activity, o.description, o.message].find((x) => typeof x === "string") as string | undefined;
    const at = [o.date, o.at, o.time, o.timestamp].find((x) => typeof x === "string" || typeof x === "number");
    return label ? [{ label: label.slice(0, 200), at: at ? String(at).slice(0, 40) : "" }] : [];
  });
}
