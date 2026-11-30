import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { limitBy } from "@/lib/rate-limit";

export type SearchHit = { type: "product" | "order" | "customer" | "discount" | "page"; id: string; title: string; subtitle?: string; href: string };

const PER_TYPE = 5;
const has = (perms: string[], p: string) => perms.includes(p);

/** Permission-aware global admin search. Staff session required; each group only appears if the caller may read it. */
export async function GET(req: Request) {
  const session = await auth();
  const u = session?.user;
  if (!u || u.role === "CUSTOMER") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!(await limitBy("admin-search", u.id, 90, 60))) return NextResponse.json({ error: "Too many searches" }, { status: 429 });

  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 80);
  if (q.length < 2) return NextResponse.json({ results: [] satisfies SearchHit[] }, { headers: { "cache-control": "no-store" } });
  const perms = u.permissions ?? [];
  const ci = { contains: q, mode: "insensitive" as const };
  const orderNo = /^#?(\d{1,9})$/.exec(q);

  const [products, orders, customers, discounts, pages] = await Promise.all([
    has(perms, "products:read")
      ? db.product.findMany({
          where: { OR: [{ title: ci }, { pid: ci }, { variants: { some: { sku: ci } } }] },
          select: { id: true, title: true, pid: true, status: true },
          orderBy: { updatedAt: "desc" },
          take: PER_TYPE,
        })
      : [],
    has(perms, "orders:read")
      ? db.order.findMany({
          where: { OR: [...(orderNo ? [{ number: Number(orderNo[1]) }] : []), { customer: { email: ci } }] },
          select: { id: true, number: true, status: true, customer: { select: { email: true } } },
          orderBy: { createdAt: "desc" },
          take: PER_TYPE,
        })
      : [],
    has(perms, "customers:read")
      ? db.customer.findMany({ where: { OR: [{ email: ci }, { name: ci }, { phone: ci }] }, select: { id: true, email: true, name: true }, orderBy: { createdAt: "desc" }, take: PER_TYPE })
      : [],
    has(perms, "discounts:manage")
      ? db.discount.findMany({ where: { OR: [{ code: ci }, { title: ci }] }, select: { id: true, code: true, title: true, isActive: true }, orderBy: { createdAt: "desc" }, take: PER_TYPE })
      : [],
    has(perms, "pages:write")
      ? db.pageLayout.findMany({ where: { type: "CUSTOM_PAGE", slug: ci }, select: { id: true, slug: true, isPublished: true }, take: PER_TYPE })
      : [],
  ]);

  const results: SearchHit[] = [
    ...products.map((p): SearchHit => ({ type: "product", id: p.id, title: p.title, subtitle: [p.pid, p.status].filter(Boolean).join(" - "), href: `/admin/products/${p.id}` })),
    ...orders.map((o): SearchHit => ({ type: "order", id: o.id, title: `Order #${o.number}`, subtitle: [o.status, o.customer?.email].filter(Boolean).join(" - "), href: `/admin/orders/${o.id}` })),
    ...customers.map((c): SearchHit => ({ type: "customer", id: c.id, title: c.name || c.email, subtitle: c.name ? c.email : undefined, href: `/admin/customers/${c.id}` })),
    ...discounts.map((d): SearchHit => ({ type: "discount", id: d.id, title: d.code ?? d.title, subtitle: `${d.title}${d.isActive ? "" : " - inactive"}`, href: `/admin/discounts/${d.id}` })),
    ...pages.map((p): SearchHit => ({ type: "page", id: p.id, title: `/${p.slug ?? ""}`, subtitle: p.isPublished ? "Published" : "Draft", href: "/admin/pages" })),
  ];
  return NextResponse.json({ results }, { headers: { "cache-control": "no-store" } });
}
