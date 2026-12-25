import { db } from "@/lib/db";
import { requirePermission } from "@/lib/guard";
import { Badge, ButtonLink, EmptyState, Input, Button, Pagination, PageHeader, Table, TableWrap, TBody, Td, Th, THead, Tr } from "@/components/ui";
import { buildWhere, filterQuery, parseFilters, redact } from "./lib";

const PAGE_SIZE = 50;

export default async function ActivityPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requirePermission("audit:read");
  const sp = await searchParams;
  const f = parseFilters(sp);
  const where = buildWhere(f);
  const pageRaw = Number(Array.isArray(sp.page) ? sp.page[0] : sp.page);
  const page = Number.isInteger(pageRaw) && pageRaw > 0 && pageRaw < 10_000 ? pageRaw : 1;

  const [rows, total] = await Promise.all([
    db.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE, include: { user: { select: { email: true, name: true } } } }),
    db.auditLog.count({ where }),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const hasFilters = Boolean(filterQuery(sp));
  const href = (p: number) => `/admin/activity?${filterQuery(sp, { page: String(p) })}`;
  const fmt = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "medium", timeZone: "UTC" });

  return (
    <div>
      <PageHeader
        title="Activity log"
        description="Every sensitive action taken in the admin. Secrets are redacted."
        actions={<ButtonLink href={`/admin/activity/export?${filterQuery(sp)}`} variant="secondary">Export CSV</ButtonLink>}
      />

      <form method="get" className="mb-5 grid grid-cols-1 gap-3 rounded-xl border border-border bg-surface p-4 sm:grid-cols-2 lg:grid-cols-4" role="search" aria-label="Filter activity">
        <Input name="q" defaultValue={f.q} placeholder="Search action or entity id" aria-label="Search" />
        <Input name="user" defaultValue={f.user} placeholder="User email" aria-label="User email" />
        <Input name="action" defaultValue={f.action} placeholder="Action prefix (e.g. product.)" aria-label="Action prefix" />
        <Input name="entity" defaultValue={f.entity} placeholder="Entity type (e.g. Product)" aria-label="Entity type" />
        <Input name="ip" defaultValue={f.ip} placeholder="IP starts with" aria-label="IP address" />
        <Input name="from" type="date" defaultValue={f.from?.toISOString().slice(0, 10)} aria-label="From date" />
        <Input name="to" type="date" defaultValue={f.to?.toISOString().slice(0, 10)} aria-label="To date" />
        <div className="flex gap-2">
          <Button type="submit" variant="primary">Apply</Button>
          {hasFilters && <ButtonLink href="/admin/activity" variant="ghost">Clear</ButtonLink>}
        </div>
      </form>

      {rows.length === 0 ? (
        <EmptyState title={hasFilters ? "No matching activity" : "No activity yet"} description={hasFilters ? "Try widening the date range or clearing filters." : "Actions taken by your team will be recorded here."} />
      ) : (
        <TableWrap>
          <Table>
            <THead>
              <Tr><Th>When (UTC)</Th><Th>User</Th><Th>Action</Th><Th>Entity</Th><Th>IP</Th><Th>Details</Th></Tr>
            </THead>
            <TBody>
              {rows.map((r) => {
                const meta = r.metadata ? JSON.stringify(redact(r.metadata), null, 2) : null;
                return (
                  <Tr key={r.id} className="align-top">
                    <Td className="whitespace-nowrap text-muted">{fmt.format(r.createdAt)}</Td>
                    <Td>{r.user?.email ?? <span className="text-muted">system</span>}</Td>
                    <Td><Badge tone="info">{r.action}</Badge></Td>
                    <Td className="text-[13px]">{r.entityType ? <>{r.entityType}<span className="block max-w-40 truncate font-mono text-xs text-muted" title={r.entityId ?? ""}>{r.entityId}</span></> : "-"}</Td>
                    <Td className="font-mono text-xs text-muted">{r.ip ?? "-"}</Td>
                    <Td>
                      {meta ? (
                        <details>
                          <summary className="cursor-pointer text-[13px] text-accent">View</summary>
                          <pre className="mt-2 max-h-60 max-w-md overflow-auto rounded-lg bg-surface-muted p-2 text-xs text-text">{meta}</pre>
                        </details>
                      ) : (
                        <span className="text-muted">-</span>
                      )}
                    </Td>
                  </Tr>
                );
              })}
            </TBody>
          </Table>
        </TableWrap>
      )}
      <Pagination prevHref={page > 1 ? href(page - 1) : null} nextHref={page < pages ? href(page + 1) : null} summary={`${total.toLocaleString("en-US")} events - page ${page} of ${pages}`} />
    </div>
  );
}
