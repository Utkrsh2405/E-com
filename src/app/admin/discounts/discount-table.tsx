"use client";

import Link from "next/link";
import { useState } from "react";
import { bulkDiscountAction } from "@/lib/discounts/actions";
import { Badge, Button, Table, TableWrap, TBody, Td, Th, THead, Tr } from "@/components/ui";
import type { DiscountStatus } from "@/lib/discounts/schema";
import { StatusBadge } from "./status-badge";

export type Row = {
  id: string; title: string; code: string | null; method: string; typeLabel: string; valueLabel: string;
  status: DiscountStatus; used: number; limit: number | null; ends: string | null;
};

export default function DiscountTable({ rows }: { rows: Row[] }) {
  const [sel, setSel] = useState<Set<string>>(new Set());
  const all = rows.length > 0 && sel.size === rows.length;
  const toggle = (id: string) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const exportHref = `/api/admin/discounts/export?kind=discounts&ids=${[...sel].join(",")}`;

  return (
    <form action={bulkDiscountAction}>
      <div className={`mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface-muted px-3 py-2 text-sm ${sel.size ? "" : "hidden"}`} role="toolbar" aria-label="Bulk actions">
        <span className="font-medium">{sel.size} selected</span>
        <Button type="submit" name="op" value="activate" size="sm" variant="secondary">Activate</Button>
        <Button type="submit" name="op" value="deactivate" size="sm" variant="secondary">Deactivate</Button>
        <Button type="submit" name="op" value="duplicate" size="sm" variant="secondary">Duplicate</Button>
        <a href={exportHref} className="inline-flex h-8 items-center rounded-lg border border-border-strong bg-surface px-3 text-[13px] hover:bg-surface-muted">Export CSV</a>
        <Button type="submit" name="op" value="delete" size="sm" variant="danger" onClick={(e) => { if (!confirm(`Permanently delete ${sel.size} discount(s) and their redemption history?`)) e.preventDefault(); }}>Delete</Button>
      </div>
      {[...sel].map((id) => <input key={id} type="hidden" name="ids" value={id} />)}
      <TableWrap>
        <Table>
          <THead>
            <Tr className="hover:bg-transparent">
              <Th className="w-10"><input type="checkbox" aria-label="Select all" checked={all} onChange={() => setSel(all ? new Set() : new Set(rows.map((r) => r.id)))} className="accent-[var(--accent)]" /></Th>
              <Th>Discount</Th><Th>Status</Th><Th>Type</Th><Th>Value</Th><Th className="text-right">Used</Th><Th>Ends</Th>
            </Tr>
          </THead>
          <TBody>
            {rows.map((r) => (
              <Tr key={r.id}>
                <Td><input type="checkbox" aria-label={`Select ${r.title}`} checked={sel.has(r.id)} onChange={() => toggle(r.id)} className="accent-[var(--accent)]" /></Td>
                <Td className="min-w-56">
                  <Link href={`/admin/discounts/${r.id}`} className="font-medium hover:text-accent hover:underline">{r.title}</Link>
                  <div className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
                    {r.code ? <code className="rounded bg-surface-muted px-1.5 font-mono">{r.code}</code> : <Badge tone="info">Automatic</Badge>}
                  </div>
                </Td>
                <Td><StatusBadge status={r.status} /></Td>
                <Td className="text-muted">{r.typeLabel}</Td>
                <Td className="whitespace-nowrap">{r.valueLabel}</Td>
                <Td className="text-right tabular-nums">{r.used}{r.limit != null ? ` / ${r.limit}` : ""}</Td>
                <Td className="whitespace-nowrap text-muted">{r.ends ?? "Never"}</Td>
              </Tr>
            ))}
          </TBody>
        </Table>
      </TableWrap>
    </form>
  );
}
