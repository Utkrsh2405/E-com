"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { adjustVariantStock } from "@/lib/inventory/actions";
import { Alert, Badge, Button, EmptyState, Input, Table, TableWrap, TBody, Td, Th, THead, Tr } from "@/components/ui";
import { BulkPanel } from "./bulk-panel";
import { HistoryDrawer } from "./history-drawer";

export type InvRow = {
  id: string; sku: string; barcode: string | null; title: string | null; stock: number; allowBackorder: boolean;
  productId: string; productTitle: string; tracked: boolean;
};

const REASONS = ["manual", "restock", "correction", "return", "damage"] as const;
type Reason = (typeof REASONS)[number];
type Msg = { tone: "success" | "danger"; text: string };

function StockCell({ row, low, canWrite, onDone }: { row: InvRow; low: number; canWrite: boolean; onDone: (m: Msg) => void }) {
  const router = useRouter();
  const [val, setVal] = useState(String(row.stock));
  const [reason, setReason] = useState<Reason>("correction");
  const [pending, start] = useTransition();
  const dirty = val.trim() !== String(row.stock);

  function save() {
    if (!/^-?\d+$/.test(val.trim())) return onDone({ tone: "danger", text: `${row.sku}: enter a whole number` });
    const n = Number(val.trim());
    start(async () => {
      const res = await adjustVariantStock({ variantId: row.id, mode: "set", qty: n, reason });
      onDone(res.ok ? { tone: "success", text: `${row.sku}: ${res.message}` } : { tone: "danger", text: `${row.sku}: ${res.error}` });
      if (res.ok) router.refresh();
      else setVal(String(row.stock));
    });
  }

  if (!canWrite) return <span className="tabular-nums">{row.stock}</span>;
  const tone = row.stock <= 0 ? "text-danger" : row.stock <= low ? "text-warning" : "";
  return (
    <div className="flex items-center justify-end gap-1">
      <Input
        type="number" step={1} inputMode="numeric" aria-label={`Stock for ${row.sku}`} value={val} disabled={pending}
        onChange={(e) => setVal(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && dirty) save();
          if (e.key === "Escape") setVal(String(row.stock));
        }}
        className={`h-8 w-24 text-right tabular-nums ${tone}`}
      />
      {dirty && (
        <>
          <select aria-label={`Reason for ${row.sku}`} value={reason} onChange={(e) => setReason(e.target.value as Reason)} className="h-8 rounded-md border border-border bg-surface px-1 text-xs">
            {REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
          <Button size="sm" variant="primary" loading={pending} onClick={save}>Save</Button>
        </>
      )}
    </div>
  );
}

export function InventoryTable({ rows, low, canWrite, filtered }: { rows: InvRow[]; low: number; canWrite: boolean; filtered: boolean }) {
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [msg, setMsg] = useState<Msg | null>(null);
  const [history, setHistory] = useState<InvRow | null>(null);
  const all = rows.length > 0 && rows.every((r) => sel.has(r.id));
  const toggle = (id: string) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  return (
    <div className="space-y-3">
      {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
      {canWrite && <BulkPanel selected={[...sel]} onClear={() => setSel(new Set())} onResult={setMsg} />}
      {rows.length === 0 ? (
        <EmptyState title={filtered ? "No variants match" : "No variants yet"} description={filtered ? "Try a different search or filter." : "Create products to start tracking inventory."} />
      ) : (
        <TableWrap>
          <Table>
            <THead>
              <Tr className="hover:bg-transparent">
                {canWrite && <Th className="w-10"><input type="checkbox" aria-label="Select all on page" checked={all} onChange={() => setSel(all ? new Set() : new Set(rows.map((r) => r.id)))} /></Th>}
                <Th>Product</Th><Th>SKU</Th><Th>Barcode</Th><Th>Status</Th><Th className="text-right">On hand</Th><Th><span className="sr-only">History</span></Th>
              </Tr>
            </THead>
            <TBody>
              {rows.map((r) => (
                <Tr key={r.id}>
                  {canWrite && <Td><input type="checkbox" aria-label={`Select ${r.sku}`} checked={sel.has(r.id)} onChange={() => toggle(r.id)} /></Td>}
                  <Td className="min-w-48">
                    <Link href={`/admin/products/${r.productId}`} className="font-medium hover:text-accent hover:underline">{r.productTitle}</Link>
                    {r.title && <div className="text-xs text-muted">{r.title}</div>}
                  </Td>
                  <Td className="font-mono text-xs">{r.sku}</Td>
                  <Td className="font-mono text-xs text-muted">{r.barcode ?? "-"}</Td>
                  <Td>
                    <div className="flex flex-wrap gap-1">
                      {!r.tracked ? <Badge tone="neutral">Not tracked</Badge>
                        : r.stock <= 0 ? <Badge tone="danger">Out of stock</Badge>
                        : r.stock <= low ? <Badge tone="warning">Low</Badge>
                        : <Badge tone="success">In stock</Badge>}
                      {r.allowBackorder && <Badge tone="info">Backorder</Badge>}
                    </div>
                  </Td>
                  <Td className="text-right"><StockCell key={`${r.id}-${r.stock}`} row={r} low={low} canWrite={canWrite} onDone={setMsg} /></Td>
                  <Td className="text-right"><Button size="sm" variant="ghost" onClick={() => setHistory(r)}>History</Button></Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        </TableWrap>
      )}
      {history && <HistoryDrawer row={history} onClose={() => setHistory(null)} />}
    </div>
  );
}
