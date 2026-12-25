import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/guard";
import { batchAction } from "@/lib/discounts/actions";
import { getBatch } from "@/lib/discounts/queries";
import { discountStatus } from "@/lib/discounts/schema";
import ConfirmButton from "../../confirm-button";
import { Alert, Button, ButtonLink, PageHeader, Pagination, StatCard, Table, TableWrap, TBody, Td, Th, THead, Tr } from "@/components/ui";
import { StatusBadge, valueLabel } from "../../status-badge";

export default async function BatchPage({ params, searchParams }: { params: Promise<{ batchId: string }>; searchParams: Promise<{ page?: string; created?: string }> }) {
  await requirePermission("discounts:manage");
  const { batchId } = await params;
  const sp = await searchParams;
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(batchId)) notFound();
  const page = Math.max(1, Number(sp.page) || 1);
  const b = await getBatch(batchId, page);
  if (!b.sample) notFound();

  return (
    <div>
      <PageHeader
        title={b.sample.title}
        description={`${valueLabel(b.sample)} · batch ${batchId.slice(0, 8)}`}
        actions={
          <div className="flex flex-wrap gap-2">
            <ButtonLink href={`/api/admin/discounts/export?kind=batch&batchId=${batchId}`} variant="secondary">Export CSV</ButtonLink>
            <form action={batchAction} className="flex gap-2">
              <input type="hidden" name="batchId" value={batchId} />
              <Button type="submit" name="op" value="deactivate" variant="secondary">Deactivate all</Button>
              <Button type="submit" name="op" value="activate" variant="secondary">Activate all</Button>
              <ConfirmButton message="Delete every code in this batch and its redemption history? This cannot be undone." type="submit" name="op" value="delete" variant="danger">Delete batch</ConfirmButton>
            </form>
          </div>
        }
      />
      {sp.created && <Alert tone="success" className="mb-4">Generated {sp.created.slice(0, 6)} unique codes.</Alert>}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Codes" value={String(b.total)} />
        <StatCard label="Active" value={String(b.active)} />
        <StatCard label="Used at least once" value={String(b.used)} />
      </div>
      <TableWrap>
        <Table>
          <THead><Tr className="hover:bg-transparent"><Th>Code</Th><Th>Status</Th><Th className="text-right">Used</Th></Tr></THead>
          <TBody>
            {b.items.map((d) => (
              <Tr key={d.id}>
                <Td><Link href={`/admin/discounts/${d.id}`} className="font-mono hover:text-accent hover:underline">{d.code}</Link></Td>
                <Td><StatusBadge status={discountStatus(d)} /></Td>
                <Td className="text-right tabular-nums">{d.usedCount}{d.usageLimit != null ? ` / ${d.usageLimit}` : ""}</Td>
              </Tr>
            ))}
          </TBody>
        </Table>
      </TableWrap>
      <div className="mt-3 flex justify-end">
        <Pagination prevHref={page > 1 ? `?page=${page - 1}` : null} nextHref={page < b.pages ? `?page=${page + 1}` : null} summary={`Page ${page} of ${b.pages} (100 per page)`} />
      </div>
    </div>
  );
}
