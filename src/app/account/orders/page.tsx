import Link from "next/link";
import { Suspense } from "react";
import { EmptyState, PageHeader, Pagination, Table, TableWrap, TBody, Td, Th, THead, Tr } from "@/components/ui";
import { StatusBadge } from "@/components/ui/sales";
import { formatINR } from "@/lib/shop/format";
import { canCustomerCancel } from "@/lib/users/order-rules";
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
        <EmptyState title="No orders yet" description="When you place an order it will show up here." />
      ) : (
        <TableWrap>
          <Table>
            <THead><Tr><Th>Order</Th><Th>Date</Th><Th>Items</Th><Th>Status</Th><Th className="text-right">Total</Th><Th className="text-right">Actions</Th></Tr></THead>
            <TBody>
              {orders.map((o) => (
                <Tr key={o.id}>
                  <Td><Link href={`/account/orders/${o.id}`} className="font-medium text-accent hover:underline">#{o.number}</Link></Td>
                  <Td className="whitespace-nowrap text-muted">{o.createdAt.toISOString().slice(0, 10)}</Td>
                  <Td>{o._count.items}</Td>
                  <Td><StatusBadge status={o.status} /></Td>
                  <Td className="text-right tabular-nums">{formatINR(o.totalPaise)}</Td>
                  <Td className="whitespace-nowrap text-right">
                    <Link href={`/account/orders/${o.id}#tracking`} className="text-accent hover:underline">Track</Link>
                    {canCustomerCancel(o.status, o._count.shipments) && (
                      <Link href={`/account/orders/${o.id}`} className="ml-3 text-danger hover:underline">Cancel</Link>
                    )}
                  </Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        </TableWrap>
      )}
      <Pagination
        prevHref={page > 1 ? `/account/orders?page=${page - 1}` : null}
        nextHref={page < pages ? `/account/orders?page=${page + 1}` : null}
        summary={`Page ${page} of ${pages}`}
      />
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
