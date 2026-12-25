import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/guard";
import { formatMoney, minorToMajorString } from "@/lib/markets/pricing";
import { approveReturn, closeReturn, markReturnReceived, refundReturn, rejectReturn, resolveReturn } from "@/lib/returns/actions";
import { canMove, parseReturnItems, REASON_LABELS, suggestedRefund, type ReturnReason } from "@/lib/returns/eligibility";
import { refundedSoFar } from "@/lib/orders/timeline";
import { Alert, Badge, Button, Card, CardBody, CardHeader, Input, PageHeader, Select, Switch, Table, TableWrap, TBody, Td, Th, THead, Textarea, Tr } from "@/components/ui";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> };

async function ReturnDetail({ params, searchParams }: Props) {
  const user = await requirePermission("returns:manage");
  const canRefundPerm = user.permissions.includes("orders:refund");
  const canSeeOrder = user.permissions.includes("orders:read");
  const { id } = await params;
  const { ok, error } = await searchParams;
  const r = await db.returnRequest.findUnique({
    where: { id },
    include: { order: { select: { id: true, number: true, status: true, currency: true, subtotalPaise: true, discountPaise: true, totalPaise: true, timeline: true, items: { select: { id: true, title: true, sku: true, quantity: true, pricePaise: true } } } } },
  });
  if (!r) notFound();
  const o = r.order;
  const items = parseReturnItems(r.items);
  const byId = new Map(o.items.map((i) => [i.id, i]));
  const suggested = suggestedRefund(items, o.items, o);
  const refundable = Math.max(0, o.totalPaise - refundedSoFar(o.timeline));
  const m = (n: number) => formatMoney(n, o.currency);
  const [reasonKey, ...rest] = r.reason.split(":");
  const comment = rest.join(":").trim();

  return (
    <div>
      <Link href="/admin/returns" className="mb-3 inline-flex text-[13px] text-muted hover:text-text">&larr; Back to returns</Link>
      <PageHeader
        title={<span className="flex flex-wrap items-center gap-3">Return {r.id.slice(-8)} <Badge tone="info">{r.status}</Badge></span>}
        description={<>Order {canSeeOrder ? <Link className="text-accent hover:underline" href={`/admin/orders/${o.id}`}>#{o.number}</Link> : `#${o.number}`} · requested {r.createdAt.toISOString().slice(0, 16).replace("T", " ")} UTC</>}
      />
      {(ok || error) && <div className="mb-4">{ok ? <Alert tone="success">{ok}</Alert> : <Alert tone="danger">{error}</Alert>}</div>}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-6">
          <Card>
            <CardHeader title="Items to return" />
            <TableWrap className="rounded-none border-0">
              <Table>
                <THead><Tr><Th>Item</Th><Th>Qty</Th><Th className="text-right">Unit price</Th></Tr></THead>
                <TBody>
                  {items.map((i) => {
                    const oi = byId.get(i.orderItemId);
                    return <Tr key={i.orderItemId}><Td>{oi?.title ?? "Removed item"} <span className="text-muted">{oi?.sku}</span></Td><Td className="tabular-nums">{i.quantity}</Td><Td className="text-right tabular-nums">{oi ? m(oi.pricePaise) : "-"}</Td></Tr>;
                  })}
                </TBody>
              </Table>
            </TableWrap>
          </Card>
          <Card>
            <CardHeader title="Customer's reason" />
            <CardBody className="space-y-2 text-sm">
              <p className="font-medium text-text">{REASON_LABELS[reasonKey as ReturnReason] ?? "Other"}</p>
              {comment && <p className="whitespace-pre-wrap break-words text-muted">{comment}</p>}
              {r.note && <div className="rounded-lg bg-surface-muted p-3"><p className="text-xs font-medium uppercase tracking-wide text-muted">Latest staff note</p><p className="mt-1 whitespace-pre-wrap break-words">{r.note}</p></div>}
              {r.resolution && <p className="text-muted">Resolution: {r.resolution.replace("_", " ")}{r.refundPaise ? ` (${m(r.refundPaise)} refunded)` : ""}</p>}
            </CardBody>
          </Card>
        </div>

        <div className="space-y-6">
          {canMove(r.status, "APPROVED") && (
            <Card>
              <CardHeader title="Review" />
              <CardBody className="space-y-3">
                <form action={approveReturn} className="space-y-2">
                  <input type="hidden" name="id" value={r.id} />
                  <Textarea name="note" rows={2} maxLength={500} placeholder="Note to the customer (optional)" aria-label="Approval note" />
                  <Button type="submit" variant="primary" className="w-full">Approve return</Button>
                </form>
                <form action={rejectReturn} className="space-y-2 border-t border-border pt-3">
                  <input type="hidden" name="id" value={r.id} />
                  <Textarea name="note" rows={2} maxLength={500} required placeholder="Reason for rejection (sent to the customer)" aria-label="Rejection note" />
                  <Button type="submit" variant="danger" className="w-full">Reject return</Button>
                </form>
              </CardBody>
            </Card>
          )}

          {r.status === "APPROVED" && (
            <Card>
              <CardHeader title="Mark received" />
              <CardBody>
                <form action={markReturnReceived} className="space-y-2">
                  <input type="hidden" name="id" value={r.id} />
                  <Switch name="restock" defaultChecked label="Return the items to stock" />
                  <Input name="note" maxLength={500} placeholder="Condition notes (optional)" aria-label="Note" />
                  <Button type="submit" variant="secondary" className="w-full">Items received</Button>
                </form>
              </CardBody>
            </Card>
          )}

          {(r.status === "APPROVED" || r.status === "RECEIVED") && (
            <Card>
              <CardHeader title="Refund" description={`Suggested ${m(suggested)} (discount-adjusted). Refundable on order: ${m(refundable)}.`} />
              <CardBody className="space-y-3">
                {canRefundPerm ? (
                  <form action={refundReturn} className="space-y-2">
                    <input type="hidden" name="id" value={r.id} />
                    <Input name="amount" inputMode="decimal" placeholder={`Amount in ${o.currency} (blank = ${minorToMajorString(suggested, o.currency)})`} aria-label="Refund amount" />
                    <Switch name="manual" label="Record manual refund (no provider call)" />
                    <Button type="submit" variant="danger" className="w-full">Issue refund</Button>
                  </form>
                ) : <p className="text-sm text-muted">You need the orders:refund permission to issue refunds.</p>}
                <form action={resolveReturn} className="space-y-2 border-t border-border pt-3">
                  <input type="hidden" name="id" value={r.id} />
                  <Select name="resolution" aria-label="Other resolution" defaultValue="exchange"><option value="exchange">Exchange (handled separately)</option><option value="store_credit">Store credit (issue a gift card)</option></Select>
                  <Input name="note" maxLength={500} placeholder="Note (optional)" aria-label="Resolution note" />
                  <Button type="submit" variant="secondary" className="w-full">Close with this resolution</Button>
                </form>
              </CardBody>
            </Card>
          )}

          {r.status === "REFUNDED" && (
            <Card><CardBody><form action={closeReturn}><input type="hidden" name="id" value={r.id} /><Button type="submit" variant="secondary" className="w-full">Close return</Button></form></CardBody></Card>
          )}
        </div>
      </div>
    </div>
  );
}

export default function Page(props: Props) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading return...</p>}>
      <ReturnDetail {...props} />
    </Suspense>
  );
}
