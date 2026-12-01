import Link from "next/link";
import { Badge, Card, CardBody, CardHeader, EmptyState, PageHeader, TableWrap, Table, THead, TBody, Tr, Th, Td } from "@/components/ui";
import { rowAction, rowActionDanger } from "@/components/ui/content";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/guard";
import { deleteRedirect } from "@/lib/seo/actions";
import RedirectForm from "./redirect-form";

export default async function RedirectsPage({
  searchParams,
}: {
  searchParams: Promise<{ edit?: string }>;
}) {
  await requirePermission("seo:write");
  const { edit } = await searchParams;
  const rules = await db.redirectRule.findMany({ orderBy: { fromPath: "asc" }, take: 1000 });
  const editing = edit ? rules.find((r) => r.id === edit) : undefined;

  return (
    <div>
      <PageHeader
        title="Redirects"
        description="Changes apply within about 30 seconds. Chains and loops are rejected; point sources at the final URL."
      />
      <Card className="mb-6">
        <CardHeader title={editing ? "Edit redirect" : "New redirect"} />
        <CardBody>
          <RedirectForm
            key={editing?.id ?? "new"}
            initial={editing ? { id: editing.id, fromPath: editing.fromPath, toPath: editing.toPath, code: editing.code } : undefined}
          />
        </CardBody>
      </Card>
      {rules.length ? (
        <TableWrap>
          <Table>
            <THead>
              <Tr>
                <Th>From</Th>
                <Th>To</Th>
                <Th>Code</Th>
                <Th className="text-right">Actions</Th>
              </Tr>
            </THead>
            <TBody>
              {rules.map((r) => (
                <Tr key={r.id}>
                  <Td className="break-all font-mono text-xs">{r.fromPath}</Td>
                  <Td className="break-all font-mono text-xs">{r.toPath}</Td>
                  <Td>
                    <Badge tone={r.code === 301 ? "info" : "neutral"}>{r.code}</Badge>
                  </Td>
                  <Td>
                    <div className="flex justify-end gap-1">
                      <Link href={`/admin/redirects?edit=${encodeURIComponent(r.id)}`} className={rowAction}>
                        Edit
                      </Link>
                      <form action={deleteRedirect}>
                        <input type="hidden" name="id" value={r.id} />
                        <button type="submit" className={rowActionDanger}>Delete</button>
                      </form>
                    </div>
                  </Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        </TableWrap>
      ) : (
        <EmptyState title="No redirects yet" description="Add one above to send old URLs to new ones." />
      )}
    </div>
  );
}
