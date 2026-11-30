import Link from "next/link";
import { Suspense } from "react";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/guard";
import { formatMoney } from "@/lib/markets/pricing";
import { Alert, Badge, ButtonLink, EmptyState, PageHeader, Pagination, Table, TableWrap, TBody, Td, Th, THead, Tr } from "@/components/ui";

const PAGE_SIZE = 25;
type SP = Promise<{ page?: string; ok?: string; error?: string }>;

async function Drafts({ searchParams }: { searchParams: SP }) {
  const user = await requirePermission("draft-orders:write");
  const canSeeCustomer = user.permissions.includes("customers:read");
  const sp = await searchParams;
  const page = Math.max(1, Math.min(10_000, Math.floor(Number(sp.page)) || 1));
  const where = { status: "DRAFT" as const };
  const [rows, total] = await Promise.all([
    db.order.findMany({
      where, orderBy: { updatedAt: "desc" }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE,
      select: { id: true, number: true, totalPaise: true, currency: true, updatedAt: true, tags: true, _count: { select: { items: true } }, ...(canSeeCustomer ? { customer: { select: { name: true, email: true } } } : {}) },
    }),
    db.order.count({ where }),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  return (
    <div>
      <PageHeader
        title="Draft orders"
        description="Create orders for phone, WhatsApp or in-person sales. Stock is only reduced when you complete a draft."
        actions={<ButtonLink href="/admin/draft-orders/new" variant="primary">Create draft order</ButtonLink>}
      />
      {(sp.ok || sp.error) && <div className="mb-4">{sp.ok ? <Alert tone="success">{sp.ok}</Alert> : <Alert tone="danger">{sp.error}</Alert>}</div>}
      {rows.length === 0 ? (
        <EmptyState title="No open drafts" description="Start a draft to sell over the phone, apply a custom price or send an invoice before payment." action={<ButtonLink href="/admin/draft-orders/new" variant="primary">Create draft order</ButtonLink>} />
      ) : (
        <TableWrap>
          <Table>
            <THead><Tr><Th>Draft</Th><Th>Customer</Th><Th>Items</Th><Th>Tags</Th><Th>Updated</Th><Th className="text-right">Total</Th></Tr></THead>
            <TBody>
              {rows.map((d) => (
                <Tr key={d.id}>
                  <Td><Link href={`/admin/draft-orders/${d.id}`} className="font-medium text-accent hover:underline">#{d.number}</Link></Td>
                  <Td>{canSeeCustomer ? (("customer" in d && (d.customer?.name || d.customer?.email)) || "-") : "-"}</Td>
                  <Td className="tabular-nums">{d._count.items}</Td>
                  <Td><div className="flex flex-wrap gap-1">{d.tags.slice(0, 3).map((t) => <Badge key={t} tone="info">{t}</Badge>)}</div></Td>
                  <Td className="whitespace-nowrap text-muted">{d.updatedAt.toISOString().slice(0, 16).replace("T", " ")}</Td>
                  <Td className="text-right tabular-nums">{formatMoney(d.totalPaise, d.currency)}</Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        </TableWrap>
      )}
      <Pagination prevHref={page > 1 ? `/admin/draft-orders?page=${page - 1}` : null} nextHref={page < pages ? `/admin/draft-orders?page=${page + 1}` : null} summary={`Page ${page} of ${pages} (${total} drafts)`} />
    </div>
  );
}

export default function Page({ searchParams }: { searchParams: SP }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading drafts...</p>}>
      <Drafts searchParams={searchParams} />
    </Suspense>
  );
}
