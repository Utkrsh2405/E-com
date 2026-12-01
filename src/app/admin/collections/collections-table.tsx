"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { bulkCollectionAction, duplicateCollection } from "@/lib/collections/list-actions";
import { SORT_LABEL, type CollectionSort } from "@/lib/collections/rules";
import { Alert, Badge, Button, Table, TableWrap, TBody, Td, Th, THead, Tr } from "@/components/ui";

export type Row = { id: string; title: string; slug: string; type: "MANUAL" | "SMART"; template: string; status: "published" | "draft"; sort: CollectionSort; image: string | null; count: number };

export function CollectionsTable({ rows }: { rows: Row[] }) {
  const router = useRouter();
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const all = rows.length > 0 && rows.every((r) => sel.has(r.id));

  const toggle = (id: string) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  function run(op: "delete" | "publish" | "unpublish" | "duplicate") {
    if (op === "delete" && !confirm(`Delete ${sel.size} collection${sel.size === 1 ? "" : "s"}? Products are not deleted. This cannot be undone.`)) return;
    start(async () => {
      const r = await bulkCollectionAction([...sel], op);
      setMsg(r.ok ? { tone: "success", text: r.message } : { tone: "danger", text: r.error });
      if (r.ok) { setSel(new Set()); router.refresh(); }
    });
  }

  function dup(id: string) {
    start(async () => {
      const r = await duplicateCollection(id);
      if (r.ok) router.push(`/admin/collections/${r.id}`);
      else setMsg({ tone: "danger", text: r.error });
    });
  }

  return (
    <div className="space-y-3">
      {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
      {sel.size > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-surface-muted px-3 py-2" role="toolbar" aria-label="Bulk actions">
          <span className="text-sm font-medium">{sel.size} selected</span>
          <Button size="sm" variant="secondary" disabled={pending} onClick={() => run("publish")}>Publish</Button>
          <Button size="sm" variant="secondary" disabled={pending} onClick={() => run("unpublish")}>Unpublish</Button>
          <Button size="sm" variant="secondary" disabled={pending} onClick={() => run("duplicate")}>Duplicate</Button>
          <Button size="sm" variant="ghost" className="text-danger" disabled={pending} onClick={() => run("delete")}>Delete</Button>
          <Button size="sm" variant="ghost" className="ml-auto" onClick={() => setSel(new Set())}>Clear</Button>
        </div>
      )}
      <TableWrap>
        <Table>
          <THead>
            <Tr className="hover:bg-transparent">
              <Th className="w-10"><input type="checkbox" aria-label="Select all" checked={all} onChange={() => setSel(all ? new Set() : new Set(rows.map((r) => r.id)))} /></Th>
              <Th>Title</Th><Th>Type</Th><Th>Status</Th><Th>Sort</Th><Th className="text-right">Products</Th><Th><span className="sr-only">Actions</span></Th>
            </Tr>
          </THead>
          <TBody>
            {rows.map((c) => (
              <Tr key={c.id}>
                <Td><input type="checkbox" aria-label={`Select ${c.title}`} checked={sel.has(c.id)} onChange={() => toggle(c.id)} /></Td>
                <Td className="min-w-48">
                  <Link href={`/admin/collections/${c.id}`} className="font-medium hover:text-accent hover:underline">{c.title}</Link>
                  <div className="text-xs text-muted">/{c.slug}</div>
                </Td>
                <Td><Badge tone={c.type === "SMART" ? "info" : "neutral"}>{c.type === "SMART" ? "Smart" : "Manual"}</Badge></Td>
                <Td><Badge tone={c.status === "published" ? "success" : "neutral"}>{c.status === "published" ? "Published" : "Draft"}</Badge></Td>
                <Td className="whitespace-nowrap text-muted">{SORT_LABEL[c.sort]}</Td>
                <Td className="text-right tabular-nums">{c.count}</Td>
                <Td className="text-right"><Button size="sm" variant="ghost" disabled={pending} onClick={() => dup(c.id)}>Duplicate</Button></Td>
              </Tr>
            ))}
          </TBody>
        </Table>
      </TableWrap>
    </div>
  );
}
