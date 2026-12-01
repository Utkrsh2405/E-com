import Link from "next/link";
import { Suspense } from "react";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/guard";
import { ReturnStatus } from "@/generated/prisma/client";
import { parseReturnItems, REASON_LABELS, type ReturnReason } from "@/lib/returns/eligibility";
import { Badge, EmptyState, PageHeader, Pagination, SegmentedControl, Table, TableWrap, TBody, Td, Th, THead, Tr, type BadgeTone } from "@/components/ui";

const PAGE_SIZE = 25;
const TONE: Record<string, BadgeTone> = { REQUESTED: "warning", APPROVED: "info", REJECTED: "danger", RECEIVED: "info", REFUNDED: "success", CLOSED: "neutral" };
type SP = Promise<{ status?: string; page?: string }>;

async function Queue({ searchParams }: { searchParams: SP }) {
  await requirePermission("returns:manage");
  const sp = await searchParams;
  const status = (Object.values(ReturnStatus) as string[]).includes(sp.status ?? "") ? (sp.status as ReturnStatus) : undefined;
  const page = Math.max(1, Math.min(10_000, Math.floor(Number(sp.page)) || 1));
  const where = status ? { status } : {};
  const [rows, total, counts] = await Promise.all([
    db.returnRequest.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE, select: { id: true, status: true, reason: true, items: true, createdAt: true, refundPaise: true, order: { select: { number: true, currency: true } } } }),
    db.returnRequest.count({ where }),
    db.returnRequest.groupBy({ by: ["status"], _count: true }),
  ]);
  const count = (s: string) => counts.find((c) => c.status === s)?._count ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const items = [
    { label: `All`, href: "/admin/returns", active: !status },
    ...Object.values(ReturnStatus).map((s) => ({ label: `${s.charAt(0)}${s.slice(1).toLowerCase()} (${count(s)})`, href: `/admin/returns?status=${s}`, active: status === s })),
  ];
  const href = (p: number) => `/admin/returns?${new URLSearchParams({ ...(status ? { status } : {}), page: String(p) })}`;
  return (
    <div>
      <PageHeader title="Returns" description={`${count("REQUESTED")} waiting for review. Customers request returns at /returns using their order number and email.`} />
      <div className="mb-4"><SegmentedControl items={items} label="Filter by status" /></div>
      {rows.length === 0 ? (
        <EmptyState title="No return requests" description={status ? "Nothing with this status." : "When a customer requests a return it will show up here."} />
      ) : (
        <TableWrap>
          <Table>
            <THead><Tr><Th>Return</Th><Th>Order</Th><Th>Status</Th><Th>Reason</Th><Th>Units</Th><Th>Requested</Th></Tr></THead>
            <TBody>
              {rows.map((r) => {
                const key = r.reason.split(":")[0] as ReturnReason;
                return (
                  <Tr key={r.id}>
                    <Td><Link className="font-medium text-accent hover:underline" href={`/admin/returns/${r.id}`}>{r.id.slice(-8)}</Link></Td>
                    <Td>#{r.order.number}</Td>
                    <Td><Badge tone={TONE[r.status] ?? "neutral"}>{r.status}</Badge></Td>
                    <Td className="text-muted">{REASON_LABELS[key] ?? "Other"}</Td>
                    <Td className="tabular-nums">{parseReturnItems(r.items).reduce((s, i) => s + i.quantity, 0)}</Td>
                    <Td className="whitespace-nowrap text-muted">{r.createdAt.toISOString().slice(0, 16).replace("T", " ")}</Td>
                  </Tr>
                );
              })}
            </TBody>
          </Table>
        </TableWrap>
      )}
      <Pagination prevHref={page > 1 ? href(page - 1) : null} nextHref={page < pages ? href(page + 1) : null} summary={`Page ${page} of ${pages} (${total} returns)`} />
    </div>
  );
}

export default function Page({ searchParams }: { searchParams: SP }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading returns...</p>}>
      <Queue searchParams={searchParams} />
    </Suspense>
  );
}
