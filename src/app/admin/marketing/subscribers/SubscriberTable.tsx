"use client";

import { useState, useTransition } from "react";
import { Alert, Badge, Button, Table, TableWrap, TBody, Td, Th, THead, Tr } from "@/components/ui";
import { deleteSubscribers, type FormState } from "@/lib/marketing/actions";

type Row = { email: string; at: string; source: string; unsubscribed: boolean };

export default function SubscriberTable({ rows }: { rows: Row[] }) {
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [msg, setMsg] = useState<FormState>(undefined);
  const [pending, start] = useTransition();
  const all = rows.length > 0 && sel.size === rows.length;
  const toggle = (e: string) => setSel((s) => { const n = new Set(s); if (n.has(e)) n.delete(e); else n.add(e); return n; });
  return (
    <div className="space-y-3">
      {msg?.ok && <Alert tone="success">{msg.ok}</Alert>}
      {msg?.error && <Alert tone="danger">{msg.error}</Alert>}
      {sel.size > 0 && (
        <div className="flex items-center gap-2 rounded-xl border border-border bg-surface-muted px-3 py-2">
          <span className="text-sm font-medium">{sel.size} selected</span>
          <Button size="sm" variant="danger" loading={pending} onClick={() => { if (confirm(`Remove ${sel.size} subscriber(s) permanently?`)) start(async () => { setMsg(await deleteSubscribers([...sel])); setSel(new Set()); }); }}>Remove</Button>
        </div>
      )}
      <TableWrap>
        <Table>
          <THead><Tr className="hover:bg-transparent"><Th className="w-10"><input type="checkbox" aria-label="Select all on this page" checked={all} onChange={() => setSel(all ? new Set() : new Set(rows.map((r) => r.email)))} /></Th><Th>Email</Th><Th>Status</Th><Th>Source</Th><Th>Subscribed</Th></Tr></THead>
          <TBody>
            {rows.map((r) => (
              <Tr key={r.email}>
                <Td><input type="checkbox" aria-label={`Select ${r.email}`} checked={sel.has(r.email)} onChange={() => toggle(r.email)} /></Td>
                <Td>{r.email}</Td>
                <Td><Badge tone={r.unsubscribed ? "neutral" : "success"}>{r.unsubscribed ? "unsubscribed" : "subscribed"}</Badge></Td>
                <Td className="text-muted">{r.source}</Td>
                <Td className="text-muted">{r.at ? r.at.slice(0, 10) : "-"}</Td>
              </Tr>
            ))}
          </TBody>
        </Table>
      </TableWrap>
    </div>
  );
}
