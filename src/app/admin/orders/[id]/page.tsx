import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/guard";
import { listActiveCouriers } from "@/lib/couriers/registry";
import { cancelOrder, changeOrderStatus, createShipment, refundOrder } from "@/lib/orders/actions";
import { allowedManualTransitions, canCancel, canRefund, canShip } from "@/lib/orders/transitions";
import { formatMoney } from "@/lib/markets/pricing";
import { countryName } from "@/lib/markets/countries";
import { addTimelineNote, editShippingAddress, refundOrderAmount, resendConfirmation, saveOrderNotes, setOrderTags } from "@/lib/orders/more-actions";
import { parseTimeline, refundedSoFar } from "@/lib/orders/timeline";
import { AddressFields } from "../../customers/_components/AddressForm";
import {
  Alert, Badge, Button, ButtonLink, Card, CardBody, CardHeader, Input, PageHeader, Select, Switch, Textarea,
  Table, TableWrap, TBody, Td, Th, THead, Tr,
} from "@/components/ui";
import { KeyValue, StatusBadge } from "@/components/ui/sales";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ok?: string; error?: string }>;
};

async function OrderDetail({ params, searchParams }: Props) {
  const user = await requirePermission("orders:read");
  const canWrite = user.permissions.includes("orders:write");
  const canSeeCustomer = user.permissions.includes("customers:read");
  const canRefundPerm = user.permissions.includes("orders:refund");
  const { id } = await params;
  const { ok, error } = await searchParams;

  const order = await db.order.findUnique({
    where: { id },
    include: {
      customer: canSeeCustomer ? { select: { email: true, name: true, phone: true } } : false,
      items: true,
      payments: { orderBy: { createdAt: "asc" } },
      shipments: { orderBy: { createdAt: "asc" } },
    },
  });
  if (!order) notFound();
  if (order.status === "DRAFT") redirect("/admin/draft-orders/" + order.id);

  const addr = canSeeCustomer ? (order.shippingAddress as Record<string, string | null> | null) : null;
  const transitions = allowedManualTransitions(
    order.status,
    order.paymentMethod,
    order.payments.some((p) => p.status === "CAPTURED"),
  );
  const showShip = canWrite && canShip(order.status, order.paymentMethod);
  const couriers = showShip
    ? ((await listActiveCouriers()) as { id: string; label: string }[]).map((c) => ({ id: String(c.id), label: c.label }))
    : [];

  const fmt = (n: number) => formatMoney(n, order.currency);
  const draftMeta = (order.utm as { draft?: { customLines?: { title: string; unitPaise: number; quantity: number }[]; overrides?: { reason?: string }[] } } | null)?.draft;
  const customLines = Array.isArray(draftMeta?.customLines) ? draftMeta.customLines : [];
  const timeline = parseTimeline(order.timeline).slice().reverse();
  const refunded = refundedSoFar(order.timeline);
  const refundable = Math.max(0, order.totalPaise - refunded);
  const canEditAddress = canWrite && ["PENDING", "PAID"].includes(order.status) && !order.shipments.some((x) => !["CANCELLED", "FAILED"].includes(x.status));
  const hidden = <p className="text-sm text-muted">Hidden (requires customers:read).</p>;
  return (
    <div>
      <Link href="/admin/orders" className="mb-3 inline-flex items-center gap-1 text-[13px] text-muted hover:text-text">
        <span aria-hidden="true">&larr;</span> Back to orders
      </Link>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            Order #{order.number} <StatusBadge status={order.status} />
          </span>
        }
        description={`${order.paymentMethod ?? "-"} · placed ${order.createdAt.toISOString().slice(0, 16).replace("T", " ")} UTC`}
      />
      {(ok || error) && (
        <div className="mb-6 space-y-3">
          {ok && <Alert tone="success">{ok}</Alert>}
          {error && <Alert tone="danger">{error}</Alert>}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="min-w-0 space-y-6">
          <Card>
            <CardHeader title="Items" />
            <TableWrap className="rounded-none border-0">
              <Table>
                <THead>
                  <Tr><Th>Product</Th><Th>Qty</Th><Th className="text-right">Amount</Th></Tr>
                </THead>
                <TBody>
                  {order.items.map((i) => (
                    <Tr key={i.id}>
                      <Td>{i.title} <span className="text-muted">({i.sku})</span></Td>
                      <Td className="whitespace-nowrap text-muted">x {i.quantity}</Td>
                      <Td className="text-right tabular-nums">{fmt(i.pricePaise * i.quantity)}</Td>
                    </Tr>
                  ))}
                  {customLines.map((c, i) => (
                    <Tr key={"c" + i}>
                      <Td>{c.title} <span className="text-muted">(custom item)</span></Td>
                      <Td className="whitespace-nowrap text-muted">x {c.quantity}</Td>
                      <Td className="text-right tabular-nums">{fmt(c.unitPaise * c.quantity)}</Td>
                    </Tr>
                  ))}
                </TBody>
              </Table>
            </TableWrap>
            <dl className="divide-y divide-border border-t border-border px-5">
              <KeyValue label="Subtotal"><span className="tabular-nums">{fmt(order.subtotalPaise)}</span></KeyValue>
              {order.discountPaise > 0 && (
                <KeyValue label={<span>Discount {order.discountCodes.map((c) => <Badge key={c} tone="warning">{c}</Badge>)}</span>}>
                  <span className="tabular-nums">-{fmt(order.discountPaise)}</span>
                </KeyValue>
              )}
              <KeyValue label={order.shippingRateName ? "Shipping (" + order.shippingRateName + ")" : "Shipping"}><span className="tabular-nums">{fmt(order.shippingPaise)}</span></KeyValue>
              <KeyValue label="Tax"><span className="tabular-nums">{fmt(order.taxPaise)}</span></KeyValue>
              {order.giftCardPaise > 0 && <KeyValue label="Gift card"><span className="tabular-nums">-{fmt(order.giftCardPaise)}</span></KeyValue>}
              <KeyValue label={<span className="font-semibold text-text">Total</span>}>
                <span className="font-semibold tabular-nums">{fmt(order.totalPaise)}</span>
              </KeyValue>
              {refunded > 0 && <KeyValue label="Refunded"><span className="tabular-nums text-danger">-{fmt(refunded)}</span></KeyValue>}
            </dl>
          </Card>

          <Card>
            <CardHeader title="Payments" />
            <CardBody>
              {order.payments.length === 0 && <p className="text-sm text-muted">No online payment (COD).</p>}
              <ul className="divide-y divide-border text-sm">
                {order.payments.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0 last:pb-0">
                    <span>{p.provider}</span>
                    <span className="flex items-center gap-3">
                      <StatusBadge status={p.status} />
                      <span className="tabular-nums">{fmt(p.amountPaise)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Shipments" />
            <CardBody>
              {order.shipments.length === 0 && <p className="text-sm text-muted">None yet.</p>}
              <ul className="divide-y divide-border text-sm">
                {order.shipments.map((s) => (
                  <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0 last:pb-0">
                    <span>{s.courier} <span className="text-muted">· AWB {s.awb ?? "-"}</span></span>
                    <span className="flex items-center gap-3">
                      <StatusBadge status={s.status} />
                      {s.labelUrl && /^https?:\/\//i.test(s.labelUrl) && (
                        <a href={s.labelUrl} target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">Label</a>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Timeline" description="Status changes, payments, shipments, emails and comments." />
            <CardBody className="space-y-4">
              {canWrite && (
                <form action={addTimelineNote} className="flex gap-2">
                  <input type="hidden" name="id" value={order.id} />
                  <Input name="text" placeholder="Leave a comment (staff only)" aria-label="Comment" maxLength={500} required />
                  <Button type="submit" variant="secondary">Post</Button>
                </form>
              )}
              {timeline.length === 0 ? <p className="text-sm text-muted">No events recorded yet.</p> : (
                <ol className="space-y-3 border-l border-border pl-4 text-sm">
                  {timeline.map((t, i) => (
                    <li key={i}>
                      <div className="flex flex-wrap items-center gap-2"><Badge tone={t.type === "refund" ? "danger" : t.type === "note" ? "info" : "neutral"}>{t.type}</Badge><span className="text-[13px] text-muted">{t.at.slice(0, 16).replace("T", " ")} UTC</span></div>
                      <p className="mt-0.5 text-text">{t.text}</p>
                    </li>
                  ))}
                </ol>
              )}
            </CardBody>
          </Card>
        </div>

        <div className="min-w-0 space-y-6">
          <Card>
            <CardHeader title="Customer" />
            <CardBody className="space-y-0.5 text-sm">
              {canSeeCustomer ? (
                <>
                  <p className="font-medium text-text">{order.customer?.name ?? "-"}</p>
                  <p className="break-words text-muted">{order.customer?.email}</p>
                  <p className="text-muted">{order.customer?.phone}</p>
                </>
              ) : hidden}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Ship to" />
            <CardBody className="text-sm">
              {!canSeeCustomer ? hidden : addr ? (
                <p className="text-text">
                  {addr.name}, {addr.line1}{addr.line2 ? `, ${addr.line2}` : ""}, {addr.city}, {addr.state} {addr.postalCode}
                  <br /><span className="text-muted">{addr.phone}{addr.country ? " · " + countryName(addr.country) : ""}</span>
                </p>
              ) : (
                <p className="text-muted">-</p>
              )}
              {canEditAddress && canSeeCustomer && (
                <details className="mt-3">
                  <summary className="cursor-pointer text-[13px] font-medium text-accent">Edit shipping address</summary>
                  <form action={editShippingAddress} className="mt-3 space-y-3">
                    <input type="hidden" name="id" value={order.id} />
                    <Input name="name" required maxLength={120} defaultValue={addr?.name ?? ""} placeholder="Recipient name" aria-label="Recipient name" />
                    <Input name="phone" maxLength={30} defaultValue={addr?.phone ?? ""} placeholder="Phone" aria-label="Phone" />
                    <AddressFields a={{ line1: addr?.line1 ?? "", line2: addr?.line2, city: addr?.city ?? "", state: addr?.state ?? "", postalCode: addr?.postalCode ?? "", country: addr?.country ?? "IN" }} idPrefix="ship" />
                    <Button type="submit" variant="secondary" size="sm">Save address</Button>
                    <p className="text-xs text-muted">Edits are recorded in the timeline and audit log. Only possible before the order ships.</p>
                  </form>
                </details>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Notes and tags" />
            <CardBody className="space-y-4 text-sm">
              {order.customerNote && (
                <div className="rounded-lg bg-surface-muted p-3"><p className="text-xs font-medium uppercase tracking-wide text-muted">Customer note</p><p className="mt-1 whitespace-pre-wrap break-words text-text">{order.customerNote}</p></div>
              )}
              <form action={saveOrderNotes} className="space-y-2">
                <input type="hidden" name="id" value={order.id} />
                <Textarea name="notes" rows={3} maxLength={2000} defaultValue={order.notes ?? ""} aria-label="Internal notes" placeholder="Internal notes (never shown to the customer)" disabled={!canWrite} />
                {canWrite && <Button type="submit" variant="secondary" size="sm">Save notes</Button>}
              </form>
              <form action={setOrderTags} className="space-y-2">
                <input type="hidden" name="id" value={order.id} />
                <Input name="tags" defaultValue={order.tags.join(", ")} aria-label="Tags" placeholder="gift, priority" disabled={!canWrite} />
                {canWrite && <Button type="submit" variant="secondary" size="sm">Save tags</Button>}
              </form>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Documents" />
            <CardBody className="space-y-2">
              {canSeeCustomer && (
                <div className="flex flex-wrap gap-2">
                  <ButtonLink href={"/admin/orders/print?type=invoice&ids=" + order.id} variant="secondary" size="sm" target="_blank">Invoice</ButtonLink>
                  <ButtonLink href={"/admin/orders/print?type=slip&ids=" + order.id} variant="secondary" size="sm" target="_blank">Packing slip</ButtonLink>
                </div>
              )}
              {canWrite && canSeeCustomer && (
                <form action={resendConfirmation}>
                  <input type="hidden" name="id" value={order.id} />
                  <Button type="submit" variant="ghost" size="sm">Resend confirmation email</Button>
                </form>
              )}
            </CardBody>
          </Card>

          {canWrite && (
            <Card>
              <CardHeader title="Actions" />
              <CardBody className="space-y-5">
                {transitions.length > 0 && (
                  <form action={changeOrderStatus} className="space-y-2">
                    <input type="hidden" name="id" value={order.id} />
                    <Select name="status" aria-label="New status">
                      {transitions.map((s) => <option key={s} value={s}>{s}</option>)}
                    </Select>
                    <Button type="submit" variant="secondary" className="w-full">Change status</Button>
                  </form>
                )}
                {showShip && (
                  <form action={createShipment} className="space-y-2">
                    <input type="hidden" name="id" value={order.id} />
                    <Select name="courier" required aria-label="Courier">
                      {couriers.length === 0 && <option value="">No active couriers</option>}
                      {couriers.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                    </Select>
                    <div className="flex items-center gap-2">
                      <Input name="weightGrams" type="number" min={1} defaultValue={500} aria-label="Weight in grams" />
                      <span className="text-xs text-muted">g</span>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <Input name="lengthCm" type="number" min={1} placeholder="L cm" aria-label="Length in cm" />
                      <Input name="widthCm" type="number" min={1} placeholder="W cm" aria-label="Width in cm" />
                      <Input name="heightCm" type="number" min={1} placeholder="H cm" aria-label="Height in cm" />
                    </div>
                    <Button type="submit" variant="primary" disabled={couriers.length === 0} className="w-full">Create shipment</Button>
                  </form>
                )}
                {(canCancel(order.status) || (canRefundPerm && canRefund(order.status))) && (
                  <div className="space-y-2 border-t border-border pt-4">
                    {canCancel(order.status) && (
                      <form action={cancelOrder}>
                        <input type="hidden" name="id" value={order.id} />
                        <Button type="submit" variant="danger" className="w-full">Cancel and restock</Button>
                      </form>
                    )}
                    {canRefundPerm && canRefund(order.status) && refundable > 0 && (
                      <details className="rounded-lg border border-border p-3">
                        <summary className="cursor-pointer text-sm font-medium text-danger">Refund</summary>
                        <form action={refundOrderAmount} className="mt-3 space-y-2">
                          <input type="hidden" name="id" value={order.id} />
                          <p className="text-xs text-muted">Refundable: {fmt(refundable)}. Leave the amount blank to refund everything left.</p>
                          <Input name="amount" inputMode="decimal" placeholder={"Amount (" + order.currency + ")"} aria-label="Refund amount" />
                          <Input name="reason" maxLength={200} placeholder="Reason (optional)" aria-label="Reason" />
                          <Switch name="manual" label="Record manual refund (cash/bank, no provider call)" />
                          <Button type="submit" variant="danger" className="w-full">Issue refund</Button>
                        </form>
                        <form action={refundOrder} className="mt-2">
                          <input type="hidden" name="id" value={order.id} />
                          <Button type="submit" variant="ghost" size="sm">Refund full remaining amount via provider</Button>
                        </form>
                      </details>
                    )}
                  </div>
                )}
              </CardBody>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

export default function OrderPage(props: Props) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading order...</p>}>
      <OrderDetail {...props} />
    </Suspense>
  );
}
