import { formatDay } from "@/lib/dates";
import Link from "next/link";
import { Suspense } from "react";
import { ButtonLink, EmptyState, PageHeader, Pagination, Table, TableWrap, TBody, Td, Th, THead, Tr } from "@/components/ui";
import { StatusBadge } from "@/components/ui/sales";
import { formatINR } from "@/lib/shop/format";
import { canCustomerCancel, orderStep } from "@/lib/users/order-rules";
import { listOwnOrders } from "@/lib/users/orders";
import { requireAccountUser } from "@/lib/users/session";

const PAGE_SIZE = 10;

async function Orders({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const user = await requireAccountUser();
  const sp = await searchParams;
  const page = Math.max(1, Math.min(10_000, Math.floor(Number(sp.page)) || 1));
  const { orders, total } = await listOwnOrders(user, page, PAGE_SIZE);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  return (
    <div>
      <PageHeader title="Your orders" description={`${total} ${total === 1 ? "order" : "orders"}`} />
      {orders.length === 0 ? (
        <EmptyState title="No orders yet" description="When you place an order it will show up here." action={<ButtonLink href="/products" variant="primary">Start shopping</ButtonLink>} />
      ) : (
        <>
        <ul className="space-y-3 sm:hidden">
          {orders.map((o) => (
            <li key={o.id} className="rounded-xl border border-border bg-surface p-4 text-sm shadow-card">
              <div className="flex items-center justify-between gap-3">
                <Link href={`/account/orders/${o.id}`} className="text-base font-semibold text-text">Order #{o.number}</Link>
                <StatusBadge status={o.status} />
              </div>
              <p className="mt-1 text-muted">
                {formatDay(o.createdAt)}, {o._count.items} {o._count.items === 1 ? "item" : "items"}
              </p>
              <div className="mt-4 flex items-center justify-between gap-3">
                <span className="text-base font-semibold tabular-nums">{formatINR(o.totalPaise)}</span>
                <span className="flex gap-2">
                  {canCustomerCancel(o.status, o._count.shipments) && <ButtonLink size="sm" variant="ghost" className="text-danger" href={`/account/orders/${o.id}#cancel`}>Cancel</ButtonLink>}
                  <ButtonLink size="sm" href={`/account/orders/${o.id}#tracking`}>{orderStep(o.status, []) < 0 ? "View" : "Track"}</ButtonLink>
                </span>
              </div>
            </li>
          ))}
        </ul>
        <TableWrap className="hidden sm:block">
          <Table>
            <THead><Tr><Th>Order</Th><Th>Date</Th><Th>Items</Th><Th>Status</Th><Th className="text-right">Total</Th><Th className="text-right">Actions</Th></Tr></THead>
            <TBody>
              {orders.map((o) => (
                <Tr key={o.id}>
                  <Td><Link href={`/account/orders/${o.id}`} className="font-medium text-accent hover:underline">#{o.number}</Link></Td>
                  <Td className="whitespace-nowrap text-muted">{formatDay(o.createdAt)}</Td>
                  <Td>{o._count.items}</Td>
                  <Td><StatusBadge status={o.status} /></Td>
                  <Td className="text-right tabular-nums">{formatINR(o.totalPaise)}</Td>
                  <Td className="whitespace-nowrap text-right">
                    {canCustomerCancel(o.status, o._count.shipments) && (
                      <ButtonLink size="sm" variant="ghost" className="mr-2 text-danger" href={`/account/orders/${o.id}#cancel`}>Cancel</ButtonLink>
                    )}
                    <ButtonLink size="sm" href={`/account/orders/${o.id}#tracking`}>{orderStep(o.status, []) < 0 ? "View" : "Track"}</ButtonLink>
                  </Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        </TableWrap>
        </>
      )}
      {pages > 1 && <Pagination
        prevHref={page > 1 ? `/account/orders?page=${page - 1}` : null}
        nextHref={page < pages ? `/account/orders?page=${page + 1}` : null}
        summary={`Page ${page} of ${pages}`}
      />}
    </div>
  );
}

export default function OrdersPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading orders...</p>}>
      <Orders searchParams={searchParams} />
    </Suspense>
  );
}
