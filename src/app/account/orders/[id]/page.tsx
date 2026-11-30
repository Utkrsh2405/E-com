import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Card, CardBody, CardHeader, PageHeader, Table, TableWrap, TBody, Td, Th, THead, Tr } from "@/components/ui";
import { KeyValue, StatusBadge } from "@/components/ui/sales";
import { formatINR } from "@/lib/shop/format";
import { addressLines, getOwnOrder, trackingEvents } from "@/lib/users/orders";
import { requireAccountUser } from "@/lib/users/session";

async function OrderDetail({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireAccountUser();
  const { id } = await params;
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) notFound();
  const order = await getOwnOrder(user, id);
  if (!order) notFound();
  const address = addressLines(order.shippingAddress);
  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader
        title={`Order #${order.number}`}
        description={`Placed ${order.createdAt.toISOString().slice(0, 10)}`}
        actions={<><StatusBadge status={order.status} /><Link href="/account/orders" className="text-[13px] text-accent hover:underline">All orders</Link></>}
      />
      <Card>
        <CardHeader title="Items" />
        <TableWrap>
          <Table>
            <THead><Tr><Th>Item</Th><Th className="text-right">Qty</Th><Th className="text-right">Price</Th></Tr></THead>
            <TBody>
              {order.items.map((i) => (
                <Tr key={i.id}>
                  <Td>{i.title}<span className="ml-2 text-xs text-muted">{i.sku}</span></Td>
                  <Td className="text-right tabular-nums">{i.quantity}</Td>
                  <Td className="text-right tabular-nums">{formatINR(i.pricePaise * i.quantity)}</Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        </TableWrap>
        <CardBody>
          <dl className="ml-auto max-w-xs divide-y divide-border">
            <KeyValue label="Subtotal">{formatINR(order.subtotalPaise)}</KeyValue>
            <KeyValue label="Shipping">{formatINR(order.shippingPaise)}</KeyValue>
            <KeyValue label="Tax">{formatINR(order.taxPaise)}</KeyValue>
            <KeyValue label={<span className="font-semibold text-text">Total</span>}><span className="font-semibold">{formatINR(order.totalPaise)}</span></KeyValue>
          </dl>
        </CardBody>
      </Card>
      <div className="grid gap-6 sm:grid-cols-2">
        <Card>
          <CardHeader title="Shipping address" />
          <CardBody className="text-sm">{address.length ? address.map((l, i) => <p key={i}>{l}</p>) : <p className="text-muted">No address on file.</p>}</CardBody>
        </Card>
        <Card>
          <CardHeader title="Payment" />
          <CardBody className="text-sm text-muted">{order.paymentMethod ?? "Not specified"}</CardBody>
        </Card>
      </div>
      <Card>
        <CardHeader title="Tracking" />
        <CardBody>
          {order.shipments.length === 0 ? (
            <p className="text-sm text-muted">No shipment yet. You will see tracking here once your order ships.</p>
          ) : (
            <ul className="space-y-4">
              {order.shipments.map((s) => (
                <li key={s.id} className="text-sm">
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{s.courier}</span>
                    {s.awb && <span className="text-muted">AWB {s.awb}</span>}
                    <StatusBadge status={s.status} />
                  </p>
                  <ol className="mt-2 space-y-1 border-l border-border pl-4 text-xs text-muted">
                    {trackingEvents(s.trackingEvents).map((e, i) => (
                      <li key={i}>{e.label}{e.at && <span className="ml-2">{e.at}</span>}</li>
                    ))}
                  </ol>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>
    </div>
  );
}

export default function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading order...</p>}>
      <OrderDetail params={params} />
    </Suspense>
  );
}
