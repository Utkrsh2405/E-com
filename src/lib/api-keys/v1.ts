import { db } from "@/lib/db";
import { hasScope } from "./tokens";

// Explicit selects: only listed fields can ever leave the API (no passwordHash, no internal notes, no raw payment payloads).

const variantSelect = { id: true, sku: true, title: true, pricePaise: true, comparePaise: true, stock: true, barcode: true, weightGrams: true, option1: true, option2: true, option3: true, allowBackorder: true } as const;

export const productSelect = {
  id: true, pid: true, title: true, slug: true, status: true, vendor: true, productType: true, tags: true, hsnCode: true,
  weightGrams: true, publishedAt: true, createdAt: true, updatedAt: true, options: true,
  variants: { select: variantSelect, orderBy: { position: "asc" as const }, take: 250 },
} as const;

export function listProducts(args: { take: number; cursor: string | null; status?: string; q?: string }) {
  const status = args.status && ["DRAFT", "ACTIVE", "ARCHIVED"].includes(args.status) ? (args.status as "DRAFT" | "ACTIVE" | "ARCHIVED") : undefined;
  return db.product.findMany({
    where: { ...(status ? { status } : {}), ...(args.q ? { OR: [{ title: { contains: args.q, mode: "insensitive" } }, { pid: { equals: args.q } }, { variants: { some: { sku: { equals: args.q } } } }] } : {}) },
    select: productSelect,
    orderBy: { id: "asc" },
    take: args.take + 1,
    ...(args.cursor ? { cursor: { id: args.cursor }, skip: 1 } : {}),
  });
}
export const getProduct = (id: string) => db.product.findUnique({ where: { id }, select: productSelect });

const orderBase = {
  id: true, number: true, status: true, currency: true, subtotalPaise: true, shippingPaise: true, taxPaise: true, discountPaise: true,
  giftCardPaise: true, totalPaise: true, discountCodes: true, paymentMethod: true, shippingRateName: true, source: true, createdAt: true, updatedAt: true, customerId: true,
  items: { select: { id: true, variantId: true, title: true, sku: true, quantity: true, pricePaise: true } },
} as const;

/** Customer contact data is only attached when the key ALSO holds customers:read. */
export function orderSelect(scopes: readonly string[]) {
  return hasScope(scopes, "customers:read") ? { ...orderBase, customer: { select: { email: true, name: true, phone: true } } } : orderBase;
}

export function listOrders(scopes: readonly string[], args: { take: number; cursor: string | null; status?: string }) {
  const valid = ["DRAFT", "PENDING", "PAID", "FULFILLED", "CANCELLED", "REFUNDED"];
  return db.order.findMany({
    where: args.status && valid.includes(args.status) ? { status: args.status as "PAID" } : { status: { not: "DRAFT" } },
    select: orderSelect(scopes),
    orderBy: { id: "asc" },
    take: args.take + 1,
    ...(args.cursor ? { cursor: { id: args.cursor }, skip: 1 } : {}),
  });
}
export const getOrder = (scopes: readonly string[], id: string) => db.order.findUnique({ where: { id }, select: orderSelect(scopes) });

export const customerSelect = { id: true, email: true, name: true, phone: true, tags: true, marketingConsent: true, createdAt: true } as const;
export function listCustomers(args: { take: number; cursor: string | null; q?: string }) {
  return db.customer.findMany({
    where: args.q ? { OR: [{ email: { contains: args.q, mode: "insensitive" } }, { name: { contains: args.q, mode: "insensitive" } }] } : {},
    select: customerSelect,
    orderBy: { id: "asc" },
    take: args.take + 1,
    ...(args.cursor ? { cursor: { id: args.cursor }, skip: 1 } : {}),
  });
}

/** Splits the fetched take+1 rows into a page plus the next cursor. */
export function paginate<T extends { id: string }>(rows: T[], take: number, encode: (id: string) => string) {
  const hasMore = rows.length > take;
  const data = hasMore ? rows.slice(0, take) : rows;
  return { data, next_cursor: hasMore ? encode(data[data.length - 1].id) : null, has_more: hasMore };
}
