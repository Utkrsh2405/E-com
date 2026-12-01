import { Card, CardBody, CardHeader, EmptyState, PageHeader, Table, TableWrap, TBody, Td, Th, THead, Tr } from "@/components/ui";
import { registerBuiltinCaches } from "@/lib/cache-tools/builtin";
import { readCacheLog } from "@/lib/cache-tools/log-read";
import { listCaches } from "@/lib/cache-tools/registry";
import { CACHE_GROUPS, KNOWN_TAGS } from "@/lib/cache-tools/tags";
import { requirePermission } from "@/lib/guard";
import { CachePanel } from "./cache-panel";

export default async function CacheToolsPage() {
  await requirePermission("cache:clear");
  registerBuiltinCaches();
  const log = await readCacheLog();
  const last = log[0];
  return (
    <div>
      <PageHeader
        title="Cache"
        description={last ? `Last cleared ${new Date(last.at).toLocaleString()} by ${last.by} (${last.action}).` : "Clear stale storefront content instantly. Nothing has been cleared yet."}
      />
      <CachePanel groups={CACHE_GROUPS} tags={KNOWN_TAGS} memoryCaches={listCaches().map((c) => c.label)} />
      <Card className="mt-6">
        <CardHeader title="Recent activity" description="Last 20 purges." />
        <CardBody>
          {log.length ? (
            <TableWrap>
              <Table>
                <THead>
                  <Tr>
                    <Th>When</Th>
                    <Th>Who</Th>
                    <Th>Action</Th>
                    <Th>Detail</Th>
                  </Tr>
                </THead>
                <TBody>
                  {log.map((l, i) => (
                    <Tr key={`${l.at}-${i}`}>
                      <Td className="whitespace-nowrap text-xs">{new Date(l.at).toLocaleString()}</Td>
                      <Td className="text-xs">{l.by}</Td>
                      <Td className="font-mono text-xs">{l.action}</Td>
                      <Td className="break-all text-xs text-muted">{l.detail}</Td>
                    </Tr>
                  ))}
                </TBody>
              </Table>
            </TableWrap>
          ) : (
            <EmptyState title="No purges yet" description="Cache clears you run here are listed with who ran them." />
          )}
        </CardBody>
      </Card>
    </div>
  );
}
