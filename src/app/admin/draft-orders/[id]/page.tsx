import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/guard";
import { getBaseCurrency } from "@/lib/markets";
import { COUNTRIES } from "@/lib/markets/countries";
import { minorToMajorString } from "@/lib/markets/pricing";
import { completeDraftPending, deleteDraft, markDraftPaid, sendDraftInvoice } from "@/lib/orders/draft-actions";
import { draftInputSchema } from "@/lib/orders/draft-calc";
import { parseTimeline } from "@/lib/orders/timeline";
import { Alert, Badge, Button, Card, CardBody, CardHeader, Field, Input, PageHeader, Select } from "@/components/ui";
import { DraftBuilder, EMPTY_STATE, type BuilderState } from "../_components/DraftBuilder";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> };

async function DraftDetail({ params, searchParams }: Props) {
  const user = await requirePermission("draft-orders:write");
  const { id } = await params;
  const { ok, error } = await searchParams;
  const currency = await getBaseCurrency();
  const o = await db.order.findUnique({
    where: { id },
    select: { id: true, number: true, status: true, source: true, utm: true, tags: true, notes: true, timeline: true, customer: { select: { id: true, name: true, email: true, phone: true } }, items: { select: { variantId: true, title: true, sku: true, quantity: true } } },
  });
  if (!o) notFound();
  if (o.status !== "DRAFT") redirect(`/admin/orders/${o.id}`);

  const saved = (o.utm as { draft?: { input?: unknown } } | null)?.draft?.input;
  const parsed = draftInputSchema.safeParse(saved ?? {});
  const input = parsed.success ? parsed.data : draftInputSchema.parse({});
  const variants = await db.productVariant.findMany({ where: { id: { in: input.lines.map((l) => l.variantId) } }, select: { id: true, pricePaise: true } });
  const base = new Map(variants.map((v) => [v.id, v.pricePaise]));
  const meta = new Map(o.items.map((i) => [i.variantId, i]));
  const initial: BuilderState = {
    ...EMPTY_STATE,
    customer: o.customer ? { id: o.customer.id, label: `${o.customer.name ?? o.customer.email} (${o.customer.email})`, email: o.customer.email, name: o.customer.name ?? "", phone: o.customer.phone ?? "" } : EMPTY_STATE.customer,
    lines: input.lines.map((l) => ({
      variantId: l.variantId, title: meta.get(l.variantId)?.title ?? "Product", sku: meta.get(l.variantId)?.sku ?? "", quantity: l.quantity,
      basePaise: base.get(l.variantId) ?? null, price: minorToMajorString(l.overridePaise ?? base.get(l.variantId) ?? 0, currency), reason: l.overrideReason ?? "",
    })),
    customLines: input.customLines.map((c) => ({ title: c.title, price: minorToMajorString(c.unitPaise, currency), quantity: c.quantity })),
    discountType: input.manualDiscount?.type ?? "none",
    discountValue: input.manualDiscount ? (input.manualDiscount.type === "percent" ? String(input.manualDiscount.value / 100) : minorToMajorString(input.manualDiscount.value, currency)) : "",
    discountReason: input.manualDiscount?.reason ?? "",
    code: input.code ?? "",
    shipping: input.shipping.mode === "rate" ? { mode: "rate", rateId: input.shipping.rateId, name: "", price: "" } : input.shipping.mode === "custom" ? { mode: "custom", rateId: "", name: input.shipping.name, price: minorToMajorString(input.shipping.pricePaise, currency) } : EMPTY_STATE.shipping,
    address: { ...EMPTY_STATE.address, ...input.address, line2: input.address.line2 ?? "" },
    notes: o.notes ?? "",
    tags: o.tags.join(", "),
  };
  const timeline = parseTimeline(o.timeline).slice().reverse().slice(0, 10);

  return (
    <div>
      <Link href="/admin/draft-orders" className="mb-3 inline-flex text-[13px] text-muted hover:text-text">&larr; Back to draft orders</Link>
      <PageHeader title={<span className="flex items-center gap-3">Draft #{o.number} <Badge tone="warning">Draft</Badge></span>} description="Stock is reserved only when you mark the draft as paid or complete it with payment pending." />
      {(ok || error) && <div className="mb-4">{ok ? <Alert tone="success">{ok}</Alert> : <Alert tone="danger">{error}</Alert>}</div>}

      <Card className="mb-6">
        <CardHeader title="Finish this order" description="Save your edits first; these actions use the saved draft." />
        <CardBody className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <form action={markDraftPaid} className="space-y-2">
            <input type="hidden" name="id" value={o.id} />
            <p className="text-sm font-medium text-text">Mark as paid</p>
            <Select name="method" aria-label="Payment method" defaultValue="upi"><option value="cash">Cash</option><option value="bank">Bank transfer</option><option value="upi">UPI</option></Select>
            <Input name="reference" placeholder="Payment reference (UTR / receipt no.)" aria-label="Payment reference" maxLength={80} />
            <Button type="submit" variant="primary" className="w-full">Mark as paid</Button>
          </form>
          <div className="space-y-4">
            <form action={sendDraftInvoice} className="space-y-2">
              <input type="hidden" name="id" value={o.id} />
              <p className="text-sm font-medium text-text">Send invoice</p>
              <Field htmlFor="payNote" hint="Optional payment instructions included in the email."><Input id="payNote" name="payNote" maxLength={400} placeholder="Pay via UPI to ..." /></Field>
              <Button type="submit" variant="secondary" className="w-full">Email invoice</Button>
            </form>
          </div>
          <div className="space-y-4">
            <form action={completeDraftPending} className="space-y-2">
              <input type="hidden" name="id" value={o.id} />
              <p className="text-sm font-medium text-text">Complete as pending</p>
              <p className="text-xs text-muted">Creates the order and reserves stock now; collect payment later (treated like cash on delivery).</p>
              <Button type="submit" variant="secondary" className="w-full">Complete, payment pending</Button>
            </form>
            <form action={deleteDraft}>
              <input type="hidden" name="id" value={o.id} />
              <Button type="submit" variant="danger" className="w-full">Delete draft</Button>
            </form>
          </div>
        </CardBody>
      </Card>

      <DraftBuilder initial={initial} draftId={o.id} currency={currency} countries={COUNTRIES.map((c) => ({ iso2: c.iso2, name: c.name }))} canSearchCustomers={user.permissions.includes("customers:read")} />

      {timeline.length > 0 && (
        <Card className="mt-6">
          <CardHeader title="Activity" />
          <CardBody><ol className="space-y-1 text-[13px]">{timeline.map((t, i) => <li key={i}><span className="text-muted">{t.at.slice(0, 16).replace("T", " ")}</span> {t.text}</li>)}</ol></CardBody>
        </Card>
      )}
    </div>
  );
}

export default function Page(props: Props) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading draft...</p>}>
      <DraftDetail {...props} />
    </Suspense>
  );
}
