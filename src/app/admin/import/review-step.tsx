"use client";

import { useMemo, useState } from "react";
import { Alert, Badge, Button, Card, CardBody, CardHeader, EmptyState, StatCard, Table, TableWrap, TBody, Td, Th, THead, Tr } from "@/components/ui";
import type { BadgeTone } from "@/components/ui";
import type { JobView } from "./view";

const tone = (a: string): BadgeTone => (a === "create" ? "success" : a === "update" ? "info" : a === "blocked" ? "danger" : "neutral");

export function ReviewStep({ job, busy, onBack, onRevalidate, onStart }: { job: JobView; busy: boolean; onBack: () => void; onRevalidate: () => void; onStart: () => void }) {
  const [filter, setFilter] = useState<"all" | "error" | "warning">("all");
  const s = job.summary;
  const issues = useMemo(() => job.issues.filter((i) => filter === "all" || i.level === filter), [job.issues, filter]);
  if (!s) return null;
  const importable = s.toCreate + s.toUpdate;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">
        <StatCard label="Products" value={s.products.toLocaleString("en-US")} />
        <StatCard label="Variants" value={s.variants.toLocaleString("en-US")} />
        <StatCard label="Will create" value={s.toCreate.toLocaleString("en-US")} />
        <StatCard label="Will update" value={s.toUpdate.toLocaleString("en-US")} />
        <StatCard label="Blocked by errors" value={s.blocked.toLocaleString("en-US")} />
        <StatCard label="Images to fetch" value={s.images.toLocaleString("en-US")} />
      </div>

      {s.blocked > 0 && (
        <Alert tone="warning" title={`${s.blocked} product(s) have errors and will be skipped`}>
          The rest can still be imported. Download the error report, fix the rows and import those products later.
        </Alert>
      )}
      {s.missingCollections.length > 0 && (
        <Alert tone="info" title="Unknown collections">
          {s.missingCollections.slice(0, 10).join(", ")}
          {s.missingCollections.length > 10 ? "..." : ""}: {job.options.createCollections ? "they will be created." : "go back to enable \"Create collections that do not exist yet\", or create them first."}
        </Alert>
      )}

      <Card>
        <CardHeader
          title="Issues"
          description={`${s.errors} error(s), ${s.warnings} warning(s). Line numbers match your file (header is line 1).`}
          actions={
            <div className="flex gap-1" role="group" aria-label="Filter issues">
              {(["all", "error", "warning"] as const).map((f) => (
                <Button key={f} size="sm" variant={filter === f ? "primary" : "ghost"} onClick={() => setFilter(f)}>
                  {f === "all" ? "All" : f === "error" ? "Errors" : "Warnings"}
                </Button>
              ))}
              <a className="ml-2 inline-flex h-8 items-center rounded-lg border border-border-strong px-3 text-sm hover:bg-surface-muted" href={`/api/admin/import/report?job=${job.id}`}>
                Download CSV
              </a>
            </div>
          }
        />
        <CardBody>
          {issues.length === 0 ? (
            <EmptyState title="No issues" description="Everything in the file looks good." />
          ) : (
            <TableWrap>
              <Table>
                <THead>
                  <Tr>
                    <Th>Line</Th>
                    <Th>Product</Th>
                    <Th>Level</Th>
                    <Th>Message</Th>
                  </Tr>
                </THead>
                <TBody>
                  {issues.map((i, k) => (
                    <Tr key={k}>
                      <Td>{i.line}</Td>
                      <Td className="font-mono text-xs">{i.handle}</Td>
                      <Td>
                        <Badge tone={i.level === "error" ? "danger" : "warning"}>{i.level}</Badge>
                      </Td>
                      <Td>{i.message}</Td>
                    </Tr>
                  ))}
                </TBody>
              </Table>
            </TableWrap>
          )}
          {job.issuesTotal > job.issues.length && <p className="mt-2 text-sm text-muted">Showing the first {job.issues.length} of {job.issuesTotal}. The CSV report has them all.</p>}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Preview" description={`First ${job.preview.length} of ${s.products.toLocaleString("en-US")} products`} />
        <CardBody>
          <TableWrap>
            <Table>
              <THead>
                <Tr>
                  <Th>Handle</Th>
                  <Th>Title</Th>
                  <Th>Action</Th>
                  <Th className="text-right">Variants</Th>
                  <Th className="text-right">Images</Th>
                  <Th className="text-right">Errors</Th>
                </Tr>
              </THead>
              <TBody>
                {job.preview.map((p) => (
                  <Tr key={p.handle}>
                    <Td className="font-mono text-xs">{p.handle}</Td>
                    <Td>{p.title}</Td>
                    <Td>
                      <Badge tone={tone(p.action)}>{p.action}</Badge>
                    </Td>
                    <Td className="text-right">{p.variants}</Td>
                    <Td className="text-right">{p.images}</Td>
                    <Td className="text-right">{p.errors}</Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
          </TableWrap>
        </CardBody>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <Button variant="secondary" onClick={onBack} disabled={busy}>
            Back to mapping
          </Button>
          <Button variant="ghost" onClick={onRevalidate} loading={busy}>
            Re-validate
          </Button>
        </div>
        <Button onClick={onStart} disabled={importable === 0 || busy}>
          Import {importable.toLocaleString("en-US")} product{importable === 1 ? "" : "s"}
        </Button>
      </div>
    </div>
  );
}
