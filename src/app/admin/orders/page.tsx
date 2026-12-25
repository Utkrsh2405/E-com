import Link from "next/link";
import { Suspense } from "react";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/guard";
import { getSetting } from "@/lib/settings/store";
import { formatMoney } from "@/lib/markets/pricing";
import { ALL_STATUSES, filtersToQuery, orderWhere, PAGE_SIZE, parseOrderFilters } from "@/lib/orders/filters";
import { bulkOrderAction, deleteOrderView, saveOrderView } from "@/lib/orders/more-actions";
import { parseViews, type OrderView } from "@/lib/orders/views";
import { Alert, Badge, Button, ButtonLink, EmptyState, Field, Input, PageHeader, Pagination, Select, Table, TableWrap, TBody, Td, Th, THead, Tr } from "@/components/ui";
import { SelectAll } from "../customers/_components/SelectAll";
import { Icon } from "@/components/admin/icons";
import { InlineStatus } from "@/components/admin/orders/InlineStatus";

type SP = Promise<Record<string, string | string[] | undefined>>;
const FORM_ID = "order-bulk";
const DATE = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
const PAY_LABEL: Record<string, string> = { cod: "Cash on delivery", upi: "UPI", paypal: "PayPal", phonepe: "PhonePe" };

async function OrdersList({ searchParams }: { searchParams: SP }) {
  const user = await requirePermission("orders:read");
  const canSeeCustomer = user.permissions.includes("customers:read");
  const canWrite = user.permissions.includes("orders:write");
  const sp = await searchParams;
  const f = parseOrderFilters(sp);
  const where = orderWhere(f, { canSeeCustomer });
  const [views, orders, total, currencies, payments] = await Promise.all([
    getSetting<OrderView[]>(`order-views:${user.id}`, parseViews, []),
    db.order.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (f.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true, number: true, status: true, totalPaise: true, currency: true, paymentMethod: true, createdAt: true, tags: true, discountCodes: true, source: true,
        payments: { where: { status: "CAPTURED" }, select: { id: true }, take: 1 },
        ...(canSeeCustomer ? { customer: { select: { email: true, name: true } } } : {}),
      },
    }),
    db.order.count({ where }),
    db.order.groupBy({ by: ["currency"] }),
    db.order.groupBy({ by: ["paymentMethod"], where: { paymentMethod: { not: null } } }),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const query = filtersToQuery(f);
  const href = (p: number) => `/admin/orders?${filtersToQuery(f, { page: String(p) })}`;
  const ok = typeof sp.ok === "string" ? sp.ok : "";
  const error = typeof sp.error === "string" ? sp.error : "";
  const filtered = !!(f.q || f.status || f.payment || f.tag || f.from || f.to || f.currency || f.discount || f.source);
  const advanced = [f.payment, f.tag, f.currency, f.from, f.to, f.discount, f.source].filter(Boolean).length;
  const chips = [["", "All"], ...ALL_STATUSES.map((s) => [s, s.charAt(0) + s.slice(1).toLowerCase()])] as [string, string][];

  return (
    <div>
      <PageHeader
        title="Orders"
        description={`${total} ${total === 1 ? "order" : "orders"}${filtered ? " match your filters" : " in total"}. Drafts live under Draft orders.`}
        actions={
          <>
            <ButtonLink href={`/admin/orders/export?${query}`} variant="secondary">Export CSV</ButtonLink>
            <ButtonLink href="/admin/draft-orders/new" variant="primary">Create order</ButtonLink>
          </>
        }
      />
      {(ok || error) && <div className="mb-4">{ok ? <Alert tone="success">{ok}</Alert> : <Alert tone="danger">{error}</Alert>}</div>}

      <nav aria-label="Status" className="mb-3 flex flex-wrap gap-2">
        {chips.map(([v, label]) => (
          <Link key={v || "all"} href={`/admin/orders?${filtersToQuery({ ...f, status: v })}`}
            aria-current={f.status === v ? "page" : undefined} className={`rounded-full border px-3.5 py-1.5 text-[13px] font-medium transition-colors ${f.status === v ? "border-accent bg-accent text-accent-foreground" : "border-border-strong text-text hover:bg-surface-muted"}`}>{label}</Link>
        ))}
      </nav>

      {views.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2 text-[13px]">
          <span className="text-muted">Saved views:</span>
          {views.map((v) => (
            <span key={v.name} className="inline-flex items-center overflow-hidden rounded-full border border-border-strong">
              <Link href={`/admin/orders?${v.query}`} className="px-3 py-1 hover:bg-surface-muted">{v.name}</Link>
              <form action={deleteOrderView}><input type="hidden" name="name" value={v.name} /><button type="submit" aria-label={`Delete view ${v.name}`} className="border-l border-border-strong px-2 py-1 text-muted hover:text-danger">&times;</button></form>
            </span>
          ))}
        </div>
      )}

      <form method="get" className="mb-4 rounded-xl border border-border bg-surface p-3 shadow-card">
        <div className="flex gap-2">
          <Input type="search" name="q" aria-label="Search orders" defaultValue={f.q} placeholder={canSeeCustomer ? "Search by order number, email, name or SKU" : "Search by order number or SKU"} className="min-w-0 flex-1" />
          <Button type="submit" variant="secondary">Search</Button>
        </div>
        <details open={advanced > 0} className="group mt-2">
          <summary className="inline-flex h-8 list-none items-center gap-1.5 rounded-lg px-2 text-[13px] font-medium text-muted hover:text-text">
            <Icon name="chevronDown" className="h-3.5 w-3.5 -rotate-90 transition-transform group-open:rotate-0" />
            More filters{advanced > 0 ? ` (${advanced} on)` : ""}
          </summary>
        <div className="grid grid-cols-1 gap-3 px-1 pb-1 pt-2 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Payment method" htmlFor="payment">
            <Select id="payment" name="payment" defaultValue={f.payment}><option value="">Any</option>{payments.map((p) => <option key={p.paymentMethod} value={p.paymentMethod ?? ""}>{p.paymentMethod}</option>)}</Select>
          </Field>
          <Field label="Tag" htmlFor="tag"><Input id="tag" name="tag" defaultValue={f.tag} /></Field>
          <Field label="Market / currency" htmlFor="currency">
            <Select id="currency" name="currency" defaultValue={f.currency}><option value="">Any</option>{currencies.map((c) => <option key={c.currency} value={c.currency}>{c.currency}</option>)}</Select>
          </Field>
          <Field label="From" htmlFor="from"><Input id="from" name="from" type="date" defaultValue={f.from} /></Field>
          <Field label="To" htmlFor="to"><Input id="to" name="to" type="date" defaultValue={f.to} /></Field>
          <Field label="Discount used" htmlFor="discount">
            <Select id="discount" name="discount" defaultValue={f.discount}><option value="">Any</option><option value="yes">Yes</option><option value="no">No</option></Select>
          </Field>
          <Field label="Source" htmlFor="source">
            <Select id="source" name="source" defaultValue={f.source}><option value="">Any</option><option value="web">Online store</option><option value="draft">Draft / manual</option><option value="api">API</option></Select>
          </Field>
        </div>
          <div className="px-1 pb-1 pt-2"><Button type="submit" variant="primary" size="sm">Apply filters</Button></div>
        </details>
        <input type="hidden" name="status" value={f.status} />
        {filtered && <ButtonLink href="/admin/orders" variant="ghost" size="sm">Clear all</ButtonLink>}
      </form>
      {filtered && (
        <form action={saveOrderView} className="mb-4 flex flex-wrap items-center gap-2 text-[13px]">
          <input type="hidden" name="query" value={query} />
          <Input name="name" placeholder="Name this view" aria-label="View name" maxLength={40} className="w-48" required />
          <Button type="submit" variant="secondary" size="sm">Save view</Button>
        </form>
      )}

      {orders.length === 0 ? (
        <EmptyState title="No orders found" description={filtered ? "No orders match these filters. Try clearing some." : "Orders will appear here once customers check out."} />
      ) : (
        <form id={FORM_ID} method="get">
          <div data-bulk-bar className="hidden">
            <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface-muted px-4 py-3 text-sm">
              <span><strong data-selected-count>0</strong> selected</span>
              <Button type="submit" name="type" value="slip" formAction="/admin/orders/print" formTarget="_blank" variant="secondary" size="sm">Print packing slips</Button>
              <Button type="submit" name="type" value="invoice" formAction="/admin/orders/print" formTarget="_blank" variant="secondary" size="sm">Print invoices</Button>
              <Button type="submit" formAction="/admin/orders/export" variant="secondary" size="sm">Export selected</Button>
              {canWrite && (
                <>
                  <Select name="op" aria-label="Bulk action" className="w-40" defaultValue="add_tag">
                    <option value="add_tag">Add tag</option><option value="remove_tag">Remove tag</option><option value="add_note">Add note</option>
                  </Select>
                  <Input name="value" placeholder="Tag or note text" aria-label="Value" className="w-52" maxLength={500} />
                  <input type="hidden" name="returnQuery" value={query} />
                  <Button type="submit" formAction={bulkOrderAction} formMethod="post" variant="primary" size="sm">Apply</Button>
                </>
              )}
            </div>
          </div>
          <TableWrap>
            <Table>
              <THead>
                <Tr>
                  <Th className="w-10"><SelectAll formId={FORM_ID} /></Th>
                  <Th>Order</Th><Th>Date</Th><Th>Customer</Th><Th>Status</Th><Th>Payment</Th><Th>Tags</Th><Th className="text-right">Total</Th>
                </Tr>
              </THead>
              <TBody>
                {orders.map((o) => (
                  <Tr key={o.id}>
                    <Td><input type="checkbox" name="ids" value={o.id} aria-label={`Select order ${o.number}`} className="h-4 w-4 accent-[var(--accent)]" /></Td>
                    <Td>
                      <Link href={o.status === "DRAFT" ? `/admin/draft-orders/${o.id}` : `/admin/orders/${o.id}`} className="font-medium text-accent hover:underline">#{o.number}</Link>
                      {o.source === "draft" && o.status !== "DRAFT" && <span className="ml-1 text-xs text-muted">manual</span>}
                    </Td>
                    <Td className="whitespace-nowrap text-muted">{DATE.format(o.createdAt)}</Td>
                    <Td>{canSeeCustomer ? (("customer" in o && (o.customer?.name || o.customer?.email)) || "-") : "-"}</Td>
                    <Td>
                      <InlineStatus
                        orderId={o.id}
                        status={o.status}
                        paymentMethod={o.paymentMethod}
                        hasCapturedPayment={o.payments.length > 0}
                        canWrite={canWrite}
                      />
                    </Td>
                    <Td className="text-muted">{o.paymentMethod ? PAY_LABEL[o.paymentMethod] ?? o.paymentMethod.charAt(0).toUpperCase() + o.paymentMethod.slice(1) : "-"}</Td>
                    <Td><div className="flex flex-wrap gap-1">{o.tags.slice(0, 2).map((t) => <Badge key={t} tone="info">{t}</Badge>)}{o.discountCodes.length > 0 && <Badge tone="warning">{o.discountCodes[0]}</Badge>}</div></Td>
                    <Td className="text-right tabular-nums">{formatMoney(o.totalPaise, o.currency)}</Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
          </TableWrap>
        </form>
      )}
      <Pagination prevHref={f.page > 1 ? href(f.page - 1) : null} nextHref={f.page < pages ? href(f.page + 1) : null} summary={`Page ${f.page} of ${pages} (${total} ${total === 1 ? "order" : "orders"})`} />
    </div>
  );
}

export default function OrdersPage({ searchParams }: { searchParams: SP }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading orders...</p>}>
      <OrdersList searchParams={searchParams} />
    </Suspense>
  );
}
