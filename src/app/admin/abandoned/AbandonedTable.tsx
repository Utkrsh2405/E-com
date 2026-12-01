"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Alert, Badge, Button, Table, TableWrap, TBody, Td, Th, THead, Tr } from "@/components/ui";
import type { BadgeTone } from "@/components/ui";
import { deleteCheckouts, markExpired, sendRecoveryNow, type ActionState } from "@/lib/abandoned/actions";
import type { CheckoutView } from "@/lib/abandoned/queries";

const TONE: Record<string, BadgeTone> = { OPEN: "warning", RECOVERED: "success", EXPIRED: "neutral", UNSUBSCRIBED: "danger" };

function ago(iso: string, now: number): string {
  const m = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60_000));
  if (m < 60) return `${m}m ago`;
  if (m < 1440) return `${Math.floor(m / 60)}h ago`;
  return `${Math.floor(m / 1440)}d ago`;
}

export default function AbandonedTable({ rows }: { rows: CheckoutView[] }) {
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<CheckoutView | null>(null);
  const [msg, setMsg] = useState<ActionState>(undefined);
  const [pending, start] = useTransition();
  const [now, setNow] = useState(0);
  useEffect(() => {
    const t = window.setTimeout(() => setNow(Date.now()), 0);
    return () => window.clearTimeout(t);
  }, [rows]);

  const ids = [...sel];
  const all = rows.length > 0 && sel.size === rows.length;
  const toggle = (id: string) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const run = (fn: (ids: string[]) => Promise<ActionState>, list: string[], confirmText?: string) => {
    if (confirmText && !confirm(confirmText)) return;
    start(async () => {
      setMsg(await fn(list));
      setSel(new Set());
      setOpen(null);
    });
  };

  return (
    <div className="space-y-3">
      {msg?.ok && <Alert tone="success">{msg.ok}</Alert>}
      {msg?.error && <Alert tone="danger">{msg.error}</Alert>}
      {sel.size > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface-muted px-3 py-2" role="toolbar" aria-label="Bulk actions">
          <span className="text-sm font-medium">{sel.size} selected</span>
          <Button size="sm" variant="primary" loading={pending} onClick={() => run(sendRecoveryNow, ids, `Send the next recovery email to ${sel.size} checkout(s) now?`)}>Send recovery email now</Button>
          <Button size="sm" variant="secondary" disabled={pending} onClick={() => run(markExpired, ids)}>Mark expired</Button>
          <Button size="sm" variant="danger" disabled={pending} onClick={() => run(deleteCheckouts, ids, `Permanently delete ${sel.size} checkout record(s)? This cannot be undone.`)}>Delete</Button>
          <Button size="sm" variant="ghost" onClick={() => setSel(new Set())}>Clear</Button>
        </div>
      )}
      <TableWrap>
        <Table>
          <THead>
            <Tr className="hover:bg-transparent">
              <Th className="w-10"><input type="checkbox" aria-label="Select all on this page" checked={all} onChange={() => setSel(all ? new Set() : new Set(rows.map((r) => r.id)))} /></Th>
              <Th>Customer</Th><Th>Status</Th><Th className="text-right">Value</Th><Th className="text-right">Items</Th><Th>Emails</Th><Th>Last activity</Th><Th><span className="sr-only">Details</span></Th>
            </Tr>
          </THead>
          <TBody>
            {rows.map((r) => (
              <Tr key={r.id}>
                <Td><input type="checkbox" aria-label={`Select ${r.email}`} checked={sel.has(r.id)} onChange={() => toggle(r.id)} /></Td>
                <Td className="max-w-[240px] truncate">{r.email}</Td>
                <Td><Badge tone={TONE[r.status] ?? "neutral"}>{r.status.toLowerCase()}</Badge></Td>
                <Td className="text-right tabular-nums">{r.totalText}</Td>
                <Td className="text-right tabular-nums">{r.itemCount}</Td>
                <Td className="tabular-nums">{r.emailsSent}/3</Td>
                <Td className="text-muted">{now ? ago(r.lastActivityAt, now) : ""}</Td>
                <Td><Button size="sm" variant="ghost" onClick={() => setOpen(r)} aria-label={`View ${r.email}`}>View</Button></Td>
              </Tr>
            ))}
          </TBody>
        </Table>
      </TableWrap>
      {open && <Drawer row={open} pending={pending} onClose={() => setOpen(null)} run={run} />}
    </div>
  );
}

function Drawer({ row, pending, onClose, run }: { row: CheckoutView; pending: boolean; onClose: () => void; run: (fn: (ids: string[]) => Promise<ActionState>, list: string[], c?: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const canSend = row.status === "OPEN" && row.emailsSent < 3;
  const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleString() : "-");
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40" onClick={onClose}>
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Checkout details" onClick={(e) => e.stopPropagation()} className="h-full w-full max-w-md overflow-y-auto border-l border-border bg-surface p-5 text-text shadow-xl outline-none">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-semibold">{row.email}</h2>
            <Badge tone={TONE[row.status] ?? "neutral"}>{row.status.toLowerCase()}</Badge>
          </div>
          <Button size="sm" variant="ghost" onClick={onClose} aria-label="Close">Close</Button>
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
          <div><dt className="text-muted">Cart value</dt><dd className="font-medium tabular-nums">{row.totalText}</dd></div>
          <div><dt className="text-muted">Emails sent</dt><dd className="font-medium">{row.emailsSent} of 3</dd></div>
          <div><dt className="text-muted">Last activity</dt><dd>{fmt(row.lastActivityAt)}</dd></div>
          <div><dt className="text-muted">Last email</dt><dd>{fmt(row.lastEmailAt)}</dd></div>
          <div><dt className="text-muted">Next email due</dt><dd>{row.status === "OPEN" ? fmt(row.nextDueAt) : "-"}</dd></div>
          <div><dt className="text-muted">Recovered order</dt><dd className="truncate">{row.recoveredOrderId ?? "-"}</dd></div>
        </dl>
        <h3 className="mt-5 text-sm font-medium">Items ({row.itemCount})</h3>
        <ul className="mt-2 divide-y divide-border rounded-lg border border-border text-sm">
          {row.items.length === 0 && <li className="px-3 py-2 text-muted">No items</li>}
          {row.items.map((i, k) => (
            <li key={k} className="flex justify-between gap-3 px-3 py-2"><span className="min-w-0 truncate">{i.title}</span><span className="tabular-nums text-muted">x {i.qty}</span></li>
          ))}
        </ul>
        <div className="mt-5 flex flex-wrap gap-2">
          <Button variant="primary" disabled={!canSend} loading={pending} onClick={() => run(sendRecoveryNow, [row.id])}>Send recovery email now</Button>
          <Button variant="secondary" disabled={row.status !== "OPEN" || pending} onClick={() => run(markExpired, [row.id])}>Mark expired</Button>
          <Button variant="danger" disabled={pending} onClick={() => run(deleteCheckouts, [row.id], "Delete this checkout record permanently?")}>Delete</Button>
        </div>
        {!canSend && <p className="mt-2 text-xs text-muted">Emails can only be sent for open checkouts that have received fewer than 3 emails. Unsubscribed customers are never emailed.</p>}
      </div>
    </div>
  );
}
