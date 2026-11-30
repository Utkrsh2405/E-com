import type { Prisma } from "@/generated/prisma/client";
import { ORDER_STATUSES } from "./transitions";

export const ALL_STATUSES = ["DRAFT", ...ORDER_STATUSES] as const;
export const PAGE_SIZE = 25;

export type OrderFilters = {
  q: string;
  status: string;
  payment: string;
  tag: string;
  from: string; // YYYY-MM-DD
  to: string;
  currency: string;
  discount: "" | "yes" | "no";
  source: string;
  page: number;
};

const str = (v: unknown, max = 100) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function parseOrderFilters(sp: Record<string, string | string[] | undefined>): OrderFilters {
  const g = (k: string) => (Array.isArray(sp[k]) ? sp[k]![0] : sp[k]);
  const status = str(g("status"), 12).toUpperCase();
  const from = str(g("from"), 10);
  const to = str(g("to"), 10);
  const disc = str(g("discount"), 3);
  return {
    q: str(g("q"), 80),
    status: (ALL_STATUSES as readonly string[]).includes(status) ? status : "",
    payment: str(g("payment"), 20).toLowerCase().replace(/[^a-z0-9_-]/g, ""),
    tag: str(g("tag"), 40).toLowerCase(),
    from: DATE.test(from) && !Number.isNaN(Date.parse(from)) ? from : "",
    to: DATE.test(to) && !Number.isNaN(Date.parse(to)) ? to : "",
    currency: str(g("currency"), 3).toUpperCase().replace(/[^A-Z]/g, ""),
    discount: disc === "yes" || disc === "no" ? disc : "",
    source: ["web", "draft", "api"].includes(str(g("source"), 5)) ? str(g("source"), 5) : "",
    page: Math.max(1, Math.min(10_000, Math.floor(Number(g("page"))) || 1)),
  };
}

/** Builds the Prisma where for the orders list. Drafts only show when explicitly selected (status=DRAFT). */
export function orderWhere(f: OrderFilters, opts: { canSeeCustomer: boolean }): Prisma.OrderWhereInput {
  const and: Prisma.OrderWhereInput[] = [];
  and.push(f.status ? { status: f.status as Prisma.OrderWhereInput["status"] } : { status: { not: "DRAFT" } });
  if (f.payment) and.push({ paymentMethod: f.payment });
  if (f.tag) and.push({ tags: { has: f.tag } });
  if (f.currency) and.push({ currency: f.currency });
  if (f.source) and.push({ source: f.source });
  if (f.discount === "yes") and.push({ OR: [{ discountPaise: { gt: 0 } }, { NOT: { discountCodes: { isEmpty: true } } }] });
  if (f.discount === "no") and.push({ discountPaise: 0, discountCodes: { isEmpty: true } });
  if (f.from) and.push({ createdAt: { gte: new Date(`${f.from}T00:00:00.000Z`) } });
  if (f.to) and.push({ createdAt: { lt: new Date(new Date(`${f.to}T00:00:00.000Z`).getTime() + 86_400_000) } });
  if (f.q) {
    const q = f.q.replace(/^#/, "");
    const or: Prisma.OrderWhereInput[] = [{ items: { some: { sku: { contains: q, mode: "insensitive" } } } }];
    if (/^\d{1,9}$/.test(q)) or.push({ number: Number(q) });
    if (opts.canSeeCustomer) {
      or.push({ customer: { email: { contains: q, mode: "insensitive" } } }, { customer: { name: { contains: q, mode: "insensitive" } } });
    }
    and.push({ OR: or });
  }
  return { AND: and };
}

/** Round-trips filters to a query string (omits empty values) for pagination / saved views. */
export function filtersToQuery(f: Partial<OrderFilters>, extra: Record<string, string> = {}): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(f)) if (k !== "page" && v) p.set(k, String(v));
  for (const [k, v] of Object.entries(extra)) p.set(k, v);
  return p.toString();
}
