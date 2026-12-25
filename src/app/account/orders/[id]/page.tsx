import { formatDay } from "@/lib/dates";
import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Alert, Button, Card, CardBody, CardHeader, PageHeader, Table, TableWrap, TBody, Td, Th, THead, Tr } from "@/components/ui";
import { KeyValue, StatusBadge } from "@/components/ui/sales";
import { formatINR } from "@/lib/shop/format";
import { cancelOwnOrder } from "@/lib/users/order-actions";
import { canCustomerCancel, ORDER_STEPS, orderStep } from "@/lib/users/order-rules";
import { addressLines, getOwnOrder, trackingEvents } from "@/lib/users/orders";
import { requireAccountUser } from "@/lib/users/session";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ cancel?: string }> };

const CANCEL_NOTICE: Record<string, { tone: "success" | "danger"; text: string }> = {
  ok: { tone: "success", text: "Your order has been cancelled." },
  denied: { tone: "danger", text: "This order can no longer be cancelled here. Please contact us." },
  busy: { tone: "danger", text: "Too many attempts. Please wait a few minutes and try again." },
};

async function OrderDetail({ params, searchParams }: Props) {
  const user = await requireAccountUser();
  const { id } = await params;
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) notFound();
  const order = await getOwnOrder(user, id);
  if (!order) notFound();
  const address = addressLines(order.shippingAddress);
  const { cancel } = await searchParams;
  const notice = cancel && Object.hasOwn(CANCEL_NOTICE, cancel) ? CANCEL_NOTICE[cancel] : null;
  const step = orderStep(order.status, order.shipments.map((s) => s.status));
  return (
    <div className="space-y-6">
      <PageHeader
        title={`Order #${order.number}`}
        description={`Placed ${formatDay(order.createdAt)}`}
        actions={<><StatusBadge status={order.status} /><Link href="/account/orders" className="text-[13px] text-accent hover:underline">All orders</Link></>}
      />
      {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}
      {step >= 0 && (
        <ol aria-label="Order progress" className="grid grid-cols-4 gap-2 rounded-xl border border-border bg-surface p-5 text-center text-[13px] shadow-card">
          {ORDER_STEPS.map((label, i) => (
            <li key={label} aria-current={i === step ? "step" : undefined} className={i <= step ? "font-semibold text-text" : "text-muted"}>
              <span className={`mb-1.5 block h-1.5 rounded-full ${i <= step ? "bg-accent" : "bg-surface-muted"}`} aria-hidden="true" />
              {label}
            </li>
          ))}
        </ol>
      )}
      <Card>
        <CardHeader title="Items" />
        <TableWrap className="rounded-none border-0 shadow-none">
          <Table>
            <THead><Tr><Th>Item</Th><Th className="text-right">Qty</Th><Th className="text-right">Price</Th></Tr></THead>
            <TBody>
              {order.items.map((i) => (
                <Tr key={i.id}>
                  <Td>{i.title}</Td>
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
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        <Card>
          <CardHeader title="Shipping address" />
          <CardBody className="text-sm">{address.length ? address.map((l, i) => <p key={i}>{l}</p>) : <p className="text-muted">No address on file.</p>}</CardBody>
        </Card>
        <Card>
          <CardHeader title="Payment" />
          <CardBody className="text-sm text-muted">{order.paymentMethod === "cod" ? "Cash on delivery" : (order.paymentMethod ?? "Not specified")}</CardBody>
        </Card>
      </div>
      <Card id="tracking" className="scroll-mt-24">
        <CardHeader title="Tracking" />
        <CardBody>
          {order.shipments.length === 0 ? (
            <p className="text-sm text-muted">{orderStep(order.status, []) < 0 ? "This order was cancelled or refunded, so nothing will be shipped." : "No shipment yet. You will see tracking here once your order ships."}</p>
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
      {canCustomerCancel(order.status, order.shipments.length) && (
        <details id="cancel" className="scroll-mt-24 rounded-xl border border-border bg-surface p-5 text-sm shadow-card">
          <summary className="cursor-pointer font-medium text-danger">Cancel order</summary>
          <p className="my-3 text-muted">This cannot be undone. The items go back into stock.</p>
          <form action={cancelOwnOrder}>
            <input type="hidden" name="id" value={order.id} />
            <Button type="submit" variant="danger">Yes, cancel order #{order.number}</Button>
          </form>
        </details>
      )}
      {order.status === "PAID" && <p className="text-sm text-muted">Already paid? To cancel and get a refund, <Link href="/contact" className="text-accent underline">contact us</Link>.</p>}
    </div>
  );
}

export default function OrderDetailPage(props: Props) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading order...</p>}>
      <OrderDetail {...props} />
    </Suspense>
  );
}
