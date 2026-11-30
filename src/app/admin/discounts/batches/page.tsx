import Link from "next/link";
import { requirePermission } from "@/lib/guard";
import { listBatches } from "@/lib/discounts/queries";
import { ButtonLink, EmptyState, PageHeader, Table, TableWrap, TBody, Td, Th, THead, Tr } from "@/components/ui";

export default async function BatchesPage() {
  await requirePermission("discounts:manage");
  const batches = await listBatches();
  return (
    <div>
      <PageHeader title="Code batches" description="Groups of bulk-generated coupon codes." actions={<ButtonLink href="/admin/discounts/generate" variant="primary">Generate codes</ButtonLink>} />
      {batches.length === 0 ? (
        <EmptyState title="No batches yet" description="Generate hundreds of unique codes for a campaign, influencer drop or giveaway." action={<ButtonLink href="/admin/discounts/generate" variant="primary">Generate codes</ButtonLink>} />
      ) : (
        <TableWrap>
          <Table>
            <THead><Tr className="hover:bg-transparent"><Th>Batch</Th><Th>Created</Th><Th className="text-right">Codes</Th><Th className="text-right">Redemptions</Th></Tr></THead>
            <TBody>
              {batches.map((b) => (
                <Tr key={b.batchId}>
                  <Td><Link className="font-medium hover:text-accent hover:underline" href={`/admin/discounts/batches/${b.batchId}`}>{b.title || b.batchId.slice(0, 8)}</Link></Td>
                  <Td className="text-muted">{b.createdAt.toISOString().slice(0, 10)}</Td>
                  <Td className="text-right tabular-nums">{b.codes}</Td>
                  <Td className="text-right tabular-nums">{b.used}</Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        </TableWrap>
      )}
    </div>
  );
}
