import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/guard";
import { bulkDiscountAction } from "@/lib/discounts/actions";
import { discountStats, labelsFor } from "@/lib/discounts/queries";
import { discountStatus, valuesFromRow } from "@/lib/discounts/schema";
import { Alert, Button, ButtonLink, Card, CardBody, CardHeader, PageHeader, StatCard, Table, TableWrap, TBody, Td, Th, THead, Tr } from "@/components/ui";
import DiscountForm from "../discount-form";
import { StatusBadge, money } from "../status-badge";

export default async function EditDiscountPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  await requirePermission("discounts:manage");
  const { id } = await params;
  const { saved } = await searchParams;
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(id)) notFound();
  const d = await db.discount.findUnique({ where: { id } });
  if (!d) notFound();
  const [stats, labels] = await Promise.all([discountStats(id), labelsFor(d.productIds, d.collectionIds)]);

  return (
    <div>
      <PageHeader
        title={d.title}
        description={d.code ? `Code ${d.code}` : "Automatic discount"}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={discountStatus(d)} />
            {d.batchId && <ButtonLink href={`/admin/discounts/batches/${d.batchId}`} variant="secondary">View batch</ButtonLink>}
            <form action={bulkDiscountAction}>
              <input type="hidden" name="ids" value={d.id} />
              <Button type="submit" name="op" value="duplicate" variant="secondary">Duplicate</Button>
            </form>
          </div>
        }
      />
      {saved && <Alert tone="success" className="mb-4">Saved.</Alert>}

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Redemptions" value={String(stats.count)} />
        <StatCard label="Discount given" value={money(stats.discountPaise)} />
        <StatCard label="Revenue influenced" value={money(stats.revenuePaise)} />
        <StatCard label="Usage" value={d.usageLimit != null ? `${d.usedCount} / ${d.usageLimit}` : String(d.usedCount)} />
      </div>

      <DiscountForm
        id={d.id}
        initial={valuesFromRow({ ...d, config: d.config })}
        products={labels.products}
        collections={labels.collections}
        codeLocked={!!d.batchId}
      />

      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Card>
            <CardHeader title="Recent redemptions" actions={<a className="text-sm text-accent hover:underline" href={`/api/admin/discounts/export?kind=redemptions&id=${d.id}`}>Export CSV</a>} />
            <CardBody className="p-0">
              {stats.recent.length === 0 ? <p className="p-4 text-sm text-muted">Not used yet.</p> : (
                <TableWrap className="border-0">
                  <Table>
                    <THead><Tr className="hover:bg-transparent"><Th>Date</Th><Th>Order</Th><Th>Customer</Th><Th className="text-right">Discount</Th></Tr></THead>
                    <TBody>
                      {stats.recent.map((r) => (
                        <Tr key={r.id}>
                          <Td className="whitespace-nowrap text-muted">{r.createdAt.toISOString().slice(0, 16).replace("T", " ")}</Td>
                          <Td>{r.order ? <Link href={`/admin/orders/${r.order.id}`} className="hover:text-accent hover:underline">#{r.order.number}</Link> : "-"}</Td>
                          <Td className="text-muted">{r.customerEmail ?? "-"}</Td>
                          <Td className="text-right tabular-nums">{money(r.amountPaise)}</Td>
                        </Tr>
                      ))}
                    </TBody>
                  </Table>
                </TableWrap>
              )}
            </CardBody>
          </Card>
        </div>
        <Card>
          <CardHeader title="Top customers" />
          <CardBody>
            {stats.top.length === 0 ? <p className="text-sm text-muted">No data yet.</p> : (
              <ol className="space-y-2 text-sm">
                {stats.top.map((t) => (
                  <li key={t.customerEmail} className="flex justify-between gap-2">
                    <span className="truncate">{t.customerEmail}</span>
                    <span className="tabular-nums text-muted">{t._count._all}x · {money(t._sum.amountPaise ?? 0)}</span>
                  </li>
                ))}
              </ol>
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
