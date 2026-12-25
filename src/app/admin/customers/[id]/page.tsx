import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/guard";
import { formatMoney } from "@/lib/markets/pricing";
import { countryName } from "@/lib/markets/countries";
import {
  addAddress, addCustomerNote, anonymizeCustomer, deleteAddress, setCustomerTags, updateAddress, updateCustomer,
} from "@/lib/customers/actions";
import { Alert, Badge, Button, Card, CardBody, CardHeader, Field, Input, PageHeader, StatCard, Switch, Table, TableWrap, TBody, Td, Th, THead, Textarea, Tr } from "@/components/ui";
import { StatusBadge } from "@/components/ui/sales";
import { AddressFields, SubmitRow } from "../_components/AddressForm";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> };

const day = (d: Date) => d.toISOString().slice(0, 16).replace("T", " ");

async function CustomerDetail({ params, searchParams }: Props) {
  const user = await requirePermission("customers:read");
  const canWrite = user.permissions.includes("customers:write");
  const canOrders = user.permissions.includes("orders:read");
  const { id } = await params;
  const { ok, error } = await searchParams;

  const c = await db.customer.findUnique({
    where: { id },
    include: {
      addresses: { orderBy: { id: "asc" } },
      user: { select: { email: true, isActive: true, lastLoginAt: true, emailVerifiedAt: true } },
      orders: { where: { status: { not: "DRAFT" } }, orderBy: { createdAt: "desc" }, take: 50, select: { id: true, number: true, status: true, totalPaise: true, currency: true, createdAt: true } },
    },
  });
  if (!c) notFound();

  const [ltv, audits] = await Promise.all([
    db.order.groupBy({ by: ["currency"], where: { customerId: id, status: { in: ["PAID", "FULFILLED"] } }, _sum: { totalPaise: true }, _count: true }),
    db.auditLog.findMany({ where: { entityType: "Customer", entityId: id }, orderBy: { createdAt: "desc" }, take: 20, select: { action: true, createdAt: true } }),
  ]);
  const paidCount = ltv.reduce((s, r) => s + r._count, 0);
  const anonymized = c.tags.includes("anonymized") && c.email.endsWith("@anonymized.invalid");

  const timeline = [
    ...c.orders.map((o) => ({ at: o.createdAt, text: `Order #${o.number} placed (${o.status.toLowerCase()})` })),
    ...audits.map((a) => ({ at: a.createdAt, text: a.action.replace(/^customer\./, "").replace(/[._]/g, " ") })),
    { at: c.createdAt, text: "Customer created" },
  ].sort((a, b) => b.at.getTime() - a.at.getTime()).slice(0, 40);

  return (
    <div>
      <Link href="/admin/customers" className="mb-3 inline-flex text-[13px] text-muted hover:text-text">&larr; Back to customers</Link>
      <PageHeader
        title={<span className="flex flex-wrap items-center gap-3">{c.name || c.email}{c.marketingConsent && <Badge tone="success">Subscribed</Badge>}{anonymized && <Badge tone="neutral">Anonymized</Badge>}</span>}
        description={`Customer since ${c.createdAt.toISOString().slice(0, 10)}`}
      />
      {(ok || error) && <div className="mb-4">{ok ? <Alert tone="success">{ok}</Alert> : <Alert tone="danger">{error}</Alert>}</div>}

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Orders" value={String(c.orders.length)} />
        <StatCard label="Lifetime value" value={ltv.length ? ltv.map((r) => formatMoney(r._sum.totalPaise ?? 0, r.currency)).join(" + ") : "-"} />
        <StatCard label="Average order value" value={paidCount && ltv.length === 1 ? formatMoney(Math.round((ltv[0]._sum.totalPaise ?? 0) / paidCount), ltv[0].currency) : "-"} />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="min-w-0 space-y-6">
          <Card>
            <CardHeader title="Contact and consent" />
            <CardBody>
              <form action={updateCustomer} className="space-y-4">
                <input type="hidden" name="id" value={c.id} />
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Field label="Name" htmlFor="name"><Input id="name" name="name" defaultValue={c.name ?? ""} maxLength={120} disabled={!canWrite} /></Field>
                  <Field label="Phone" htmlFor="phone"><Input id="phone" name="phone" defaultValue={c.phone ?? ""} maxLength={30} disabled={!canWrite} inputMode="tel" /></Field>
                </div>
                <Field label="Email" htmlFor="email" hint={c.user ? "This customer has a login account; the email is managed from the user account." : undefined}>
                  <Input id="email" name="email" type="email" defaultValue={c.email} maxLength={200} disabled={!canWrite || !!c.user} />
                  {c.user && <input type="hidden" name="email" value={c.email} />}
                </Field>
                <Switch name="marketingConsent" defaultChecked={c.marketingConsent} disabled={!canWrite} label="Agreed to receive marketing emails" />
                {canWrite && <Button type="submit" variant="primary">Save changes</Button>}
              </form>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Addresses" description={`${c.addresses.length} saved`} />
            <CardBody className="space-y-5">
              {c.addresses.length === 0 && <p className="text-sm text-muted">No saved addresses.</p>}
              {c.addresses.map((a) => (
                <details key={a.id} className="rounded-lg border border-border p-3">
                  <summary className="cursor-pointer text-sm">
                    {a.line1}{a.line2 ? `, ${a.line2}` : ""}, {a.city}, {a.state} {a.postalCode}, {countryName(a.country)}
                  </summary>
                  {canWrite && (
                    <div className="mt-3 space-y-3">
                      <form action={updateAddress}>
                        <input type="hidden" name="id" value={c.id} />
                        <input type="hidden" name="addressId" value={a.id} />
                        <AddressFields a={a} idPrefix={`a-${a.id}`} />
                        <SubmitRow label="Save address" />
                      </form>
                      <form action={deleteAddress}>
                        <input type="hidden" name="id" value={c.id} />
                        <input type="hidden" name="addressId" value={a.id} />
                        <Button type="submit" variant="danger" size="sm">Remove address</Button>
                      </form>
                    </div>
                  )}
                </details>
              ))}
              {canWrite && (
                <details className="rounded-lg border border-dashed border-border-strong p-3">
                  <summary className="cursor-pointer text-sm font-medium text-accent">Add address</summary>
                  <form action={addAddress} className="mt-3">
                    <input type="hidden" name="id" value={c.id} />
                    <AddressFields idPrefix="new" />
                    <SubmitRow label="Add address" />
                  </form>
                </details>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Order history" />
            {c.orders.length === 0 ? (
              <CardBody><p className="text-sm text-muted">No orders yet.</p></CardBody>
            ) : (
              <TableWrap className="rounded-none border-0">
                <Table>
                  <THead><Tr><Th>Order</Th><Th>Date</Th><Th>Status</Th><Th className="text-right">Total</Th></Tr></THead>
                  <TBody>
                    {c.orders.map((o) => (
                      <Tr key={o.id}>
                        <Td>{canOrders ? <Link href={`/admin/orders/${o.id}`} className="font-medium text-accent hover:underline">#{o.number}</Link> : `#${o.number}`}</Td>
                        <Td className="whitespace-nowrap text-muted">{day(o.createdAt)}</Td>
                        <Td><StatusBadge status={o.status} /></Td>
                        <Td className="text-right tabular-nums">{formatMoney(o.totalPaise, o.currency)}</Td>
                      </Tr>
                    ))}
                  </TBody>
                </Table>
              </TableWrap>
            )}
          </Card>
        </div>

        <div className="min-w-0 space-y-6">
          <Card>
            <CardHeader title="Login account" />
            <CardBody className="space-y-1 text-sm">
              {c.user ? (
                <>
                  <p><Badge tone={c.user.isActive ? "success" : "danger"}>{c.user.isActive ? "Active" : "Disabled"}</Badge> <Badge tone={c.user.emailVerifiedAt ? "success" : "warning"}>{c.user.emailVerifiedAt ? "Email verified" : "Email unverified"}</Badge></p>
                  <p className="text-muted">Last sign-in: {c.user.lastLoginAt ? day(c.user.lastLoginAt) : "never"}</p>
                </>
              ) : (
                <p className="text-muted">No login account (guest checkout customer).</p>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Tags" />
            <CardBody>
              <form action={setCustomerTags} className="space-y-2">
                <input type="hidden" name="id" value={c.id} />
                <Input name="tags" defaultValue={c.tags.join(", ")} aria-label="Tags" disabled={!canWrite} placeholder="vip, wholesale" />
                {canWrite && <Button type="submit" variant="secondary" size="sm">Save tags</Button>}
              </form>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Internal notes" description="Never shown to the customer." />
            <CardBody className="space-y-3">
              {canWrite && (
                <form action={addCustomerNote} className="space-y-2">
                  <input type="hidden" name="id" value={c.id} />
                  <Textarea name="text" rows={2} maxLength={500} placeholder="Add a note" aria-label="New note" />
                  <Button type="submit" variant="secondary" size="sm">Add note</Button>
                </form>
              )}
              {c.notes ? <pre className="whitespace-pre-wrap break-words font-sans text-[13px] text-text">{c.notes}</pre> : <p className="text-sm text-muted">No notes yet.</p>}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Timeline" />
            <CardBody>
              <ol className="space-y-2 text-[13px]">
                {timeline.map((t, i) => (
                  <li key={i} className="flex gap-3"><span className="w-28 shrink-0 text-muted">{day(t.at)}</span><span className="text-text">{t.text}</span></li>
                ))}
              </ol>
            </CardBody>
          </Card>

          {canWrite && !anonymized && (
            <Card className="border-danger/40">
              <CardHeader title="Danger zone" />
              <CardBody>
                <details>
                  <summary className="cursor-pointer text-sm font-medium text-danger">Anonymize customer</summary>
                  <form action={anonymizeCustomer} className="mt-3 space-y-3">
                    <input type="hidden" name="id" value={c.id} />
                    <p className="text-[13px] text-muted">Replaces the name, email, phone, addresses and notes with anonymous values (GDPR-style erasure). Order totals are kept for accounting. This cannot be undone.</p>
                    <Field label="Type ANONYMIZE to confirm" htmlFor="confirm"><Input id="confirm" name="confirm" autoComplete="off" required pattern="ANONYMIZE" /></Field>
                    <Button type="submit" variant="danger">Anonymize permanently</Button>
                  </form>
                </details>
              </CardBody>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

export default function Page(props: Props) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading customer...</p>}>
      <CustomerDetail {...props} />
    </Suspense>
  );
}
