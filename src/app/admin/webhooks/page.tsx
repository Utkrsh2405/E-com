import Link from "next/link";
import { Badge, Card, CardHeader, EmptyState, PageHeader, TableWrap, Table, THead, TBody, Tr, Th, Td } from "@/components/ui";
import { rowAction, rowActionDanger } from "@/components/ui/content";
import { deleteWebhook } from "@/lib/events/actions";
import { EVENT_NAMES } from "@/lib/events/types";
import { listWebhooks, recentDeliveries } from "@/lib/events/webhooks";
import { requirePermission } from "@/lib/guard";
import { TestButton, WebhookForm } from "./webhook-form";

export default async function WebhooksPage({ searchParams }: { searchParams: Promise<{ edit?: string }> }) {
  await requirePermission("integrations:manage");
  const { edit } = await searchParams;
  const hooks = await listWebhooks();
  const editing = edit ? hooks.find((h) => h.id === edit) : undefined;
  const deliveries = recentDeliveries();

  return (
    <div>
      <PageHeader
        title="Webhooks"
        description="Outbound HTTPS callbacks. Payloads contain ids, totals (paise) and status only. Requests are signed (X-Signature, X-Timestamp), time out after 5s, retry up to 3 times, and never follow redirects. Private and internal addresses are blocked."
      />

      <WebhookForm
        key={editing?.id ?? "new"}
        allEvents={EVENT_NAMES}
        initial={editing ? { id: editing.id, url: editing.url, events: editing.events, isActive: editing.isActive } : undefined}
      />

      <Card className="mb-8 overflow-hidden">
        <CardHeader title="Endpoints" description={`${hooks.length} configured`} />
        {hooks.length ? (
          <TableWrap className="rounded-none! border-0!">
            <Table>
              <THead>
                <Tr>
                  <Th>URL</Th>
                  <Th>Events</Th>
                  <Th>Secret</Th>
                  <Th>Status</Th>
                  <Th className="text-right">Actions</Th>
                </Tr>
              </THead>
              <TBody>
                {hooks.map((h) => (
                  <Tr key={h.id} className="align-top">
                    <Td className="max-w-xs break-all font-mono text-xs">{h.url}</Td>
                    <Td>
                      <div className="flex max-w-xs flex-wrap gap-1">
                        {h.events.map((ev) => (
                          <Badge key={ev}>{ev}</Badge>
                        ))}
                      </div>
                    </Td>
                    <Td className="font-mono text-xs text-muted">whsec_****</Td>
                    <Td>
                      <Badge tone={h.isActive ? "success" : "neutral"}>{h.isActive ? "Active" : "Paused"}</Badge>
                    </Td>
                    <Td>
                      <div className="flex flex-col items-end gap-1">
                        <div className="flex gap-1">
                          <Link href={`/admin/webhooks?edit=${encodeURIComponent(h.id)}`} className={rowAction}>
                            Edit
                          </Link>
                          <form action={deleteWebhook}>
                            <input type="hidden" name="id" value={h.id} />
                            <button type="submit" className={rowActionDanger}>Delete</button>
                          </form>
                        </div>
                        <TestButton id={h.id} />
                      </div>
                    </Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
          </TableWrap>
        ) : (
          <EmptyState title="No webhooks yet" description="Add an endpoint above to start receiving events." className="border-0! rounded-none!" />
        )}
      </Card>

      <Card className="overflow-hidden">
        <CardHeader title="Recent deliveries" description="Last 50, kept in memory per server instance; resets on restart." />
        {deliveries.length ? (
          <TableWrap className="rounded-none! border-0!">
            <Table>
              <THead>
                <Tr>
                  <Th>Time</Th>
                  <Th>Event</Th>
                  <Th>Result</Th>
                  <Th>Attempts</Th>
                  <Th>Duration</Th>
                </Tr>
              </THead>
              <TBody>
                {deliveries.map((d) => (
                  <Tr key={d.id}>
                    <Td className="text-xs">{d.at}</Td>
                    <Td className="font-mono text-xs">{d.event}</Td>
                    <Td>
                      <Badge tone={d.ok ? "success" : "danger"}>{d.ok ? `OK (${d.httpStatus})` : d.error ?? "Failed"}</Badge>
                    </Td>
                    <Td className="text-xs">{d.attempts}</Td>
                    <Td className="text-xs">{d.durationMs} ms</Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
          </TableWrap>
        ) : (
          <EmptyState title="No deliveries recorded" description="Deliveries appear here once an event fires." className="border-0! rounded-none!" />
        )}
      </Card>
    </div>
  );
}
