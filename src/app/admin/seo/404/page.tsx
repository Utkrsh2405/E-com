import { publicWhere } from "@/lib/blog/visibility";
import { Badge, EmptyState, PageHeader, Table, TableWrap, TBody, Td, Th, THead, Tr } from "@/components/ui";
import { rowActionDanger } from "@/components/ui/content";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/guard";
import { suggestTarget } from "@/lib/seo/notfound-suggest";
import { clearNotFoundLog, dismissNotFound } from "./actions";
import { RedirectRow } from "./row-form";

export default async function NotFoundMonitorPage() {
  await requirePermission("seo:write");
  const [rows, products, collections, posts, redirects] = await Promise.all([
    db.notFoundLog.findMany({ orderBy: [{ hits: "desc" }, { lastSeenAt: "desc" }], take: 200 }),
    db.product.findMany({ where: { status: "ACTIVE" }, select: { slug: true }, take: 2000 }),
    db.collection.findMany({ select: { slug: true }, take: 1000 }),
    db.blogPost.findMany({ where: publicWhere(new Date()), select: { slug: true }, take: 1000 }),
    db.redirectRule.findMany({ select: { fromPath: true }, take: 5000 }),
  ]);
  const have = new Set(redirects.map((r) => r.fromPath));
  const candidates = [
    ...products.map((p) => `/products/${encodeURIComponent(p.slug)}`),
    ...collections.map((c) => `/collections/${encodeURIComponent(c.slug)}`),
    ...posts.map((b) => `/blog/${encodeURIComponent(b.slug)}`),
  ];
  const visible = rows.filter((r) => !have.has(r.path));
  const total = visible.reduce((n, r) => n + r.hits, 0);

  return (
    <div>
      <PageHeader
        title="404 monitor"
        description="Broken URLs real visitors hit. Create a redirect to recover the traffic. Query strings are never stored."
        actions={
          visible.length ? (
            <form action={clearNotFoundLog}>
              <button type="submit" className={rowActionDanger}>Clear all</button>
            </form>
          ) : null
        }
      />
      {visible.length ? (
        <>
          <p className="mb-3 text-sm text-muted">
            {visible.length} broken URLs, {total} total hits (top 200 by hits).
          </p>
          <TableWrap>
            <Table>
              <THead>
                <Tr>
                  <Th>Path</Th>
                  <Th className="text-right">Hits</Th>
                  <Th>Last seen</Th>
                  <Th>Referrer</Th>
                  <Th>Redirect to</Th>
                  <Th className="text-right">Ignore</Th>
                </Tr>
              </THead>
              <TBody>
                {visible.map((r) => (
                  <Tr key={r.path}>
                    <Td className="max-w-64 break-all font-mono text-xs">{r.path}</Td>
                    <Td className="text-right tabular-nums">
                      <Badge tone={r.hits >= 10 ? "danger" : r.hits >= 3 ? "warning" : "neutral"}>{r.hits}</Badge>
                    </Td>
                    <Td className="whitespace-nowrap text-xs text-muted">{r.lastSeenAt.toLocaleString()}</Td>
                    <Td className="max-w-48 break-all text-xs text-muted">{r.referrer ?? "direct"}</Td>
                    <Td>
                      <RedirectRow path={r.path} suggestion={suggestTarget(r.path, candidates) ?? ""} />
                    </Td>
                    <Td className="text-right">
                      <form action={dismissNotFound}>
                        <input type="hidden" name="path" value={r.path} />
                        <button type="submit" className={rowActionDanger}>Dismiss</button>
                      </form>
                    </Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
          </TableWrap>
        </>
      ) : (
        <EmptyState title="No broken URLs logged" description="When a visitor lands on a missing page it shows up here with a one-click redirect." />
      )}
    </div>
  );
}
