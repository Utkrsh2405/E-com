"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { bulkAdjustFromCsv, bulkAdjustStock } from "@/lib/inventory/actions";
import { Alert, Button, Card, CardBody, Input, Select, Textarea } from "@/components/ui";

type Msg = { tone: "success" | "danger"; text: string };
const REASONS = ["manual", "restock", "correction", "return", "damage"] as const;
type Reason = (typeof REASONS)[number];

export function BulkPanel({ selected, onClear, onResult }: { selected: string[]; onClear: () => void; onResult: (m: Msg) => void }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"set" | "add" | "subtract">("add");
  const [qty, setQty] = useState("");
  const [reason, setReason] = useState<Reason>("restock");
  const [note, setNote] = useState("");
  const [csv, setCsv] = useState("");
  const [csvReport, setCsvReport] = useState<string[]>([]);
  const [pending, start] = useTransition();

  function run() {
    if (!/^-?\d+$/.test(qty.trim())) return onResult({ tone: "danger", text: "Enter a whole number" });
    const n = Number(qty.trim());
    start(async () => {
      const r = await bulkAdjustStock({ ids: selected, mode, qty: n, reason, note: note || undefined });
      if (!r.ok) return onResult({ tone: "danger", text: r.error });
      const detail = r.failed.length ? `: ${r.failed.slice(0, 3).map((f) => `${f.ref} (${f.error})`).join("; ")}` : "";
      onResult({ tone: r.failed.length ? "danger" : "success", text: r.message + detail });
      onClear();
      router.refresh();
    });
  }

  function runCsv(apply: boolean) {
    start(async () => {
      const r = await bulkAdjustFromCsv({ text: csv, apply, mode, reason, note: note || undefined });
      if (!r.ok) return onResult({ tone: "danger", text: r.error });
      const lines = [
        ...(r.notFound.length ? [`Not found: ${r.notFound.slice(0, 15).join(", ")}${r.notFound.length > 15 ? ", …" : ""}`] : []),
        ...r.failed.slice(0, 10).map((f) => `${f.ref}: ${f.error}`),
        ...(r.errors ?? []).slice(0, 10).map((e) => `Line ${e.line}: ${e.message}`),
      ];
      setCsvReport([r.message, ...lines]);
      if (apply) {
        onResult({ tone: "success", text: r.message });
        router.refresh();
      }
    });
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {selected.length > 0 && <span className="text-sm font-medium">{selected.length} selected</span>}
        <Button size="sm" variant="secondary" aria-expanded={open} onClick={() => setOpen((v) => !v)}>Bulk adjust</Button>
        {selected.length > 0 && <Button size="sm" variant="ghost" onClick={onClear}>Clear selection</Button>}
      </div>
      {open && (
        <Card>
          <CardBody className="space-y-4">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-[10rem_8rem_10rem_1fr]">
              <Select aria-label="Mode" value={mode} onChange={(e) => setMode(e.target.value as typeof mode)}>
                <option value="add">Add</option>
                <option value="subtract">Subtract</option>
                <option value="set">Set to</option>
              </Select>
              <Input aria-label="Quantity" type="number" step={1} inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} placeholder="Qty" />
              <Select aria-label="Reason" value={reason} onChange={(e) => setReason(e.target.value as Reason)}>
                {REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
              </Select>
              <Input aria-label="Note" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (optional)" />
            </div>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="primary" loading={pending} disabled={!selected.length || !qty} onClick={run}>
                Apply to {selected.length} selected
              </Button>
              {!selected.length && <span className="text-xs text-muted">Select rows in the table first, or use the CSV paste below.</span>}
            </div>
            <div className="space-y-2 border-t border-border pt-4">
              <label htmlFor="stock-csv" className="text-sm font-medium">Paste sku,qty lines (uses the mode, reason and note above)</label>
              <Textarea id="stock-csv" rows={5} value={csv} onChange={(e) => setCsv(e.target.value)} spellCheck={false} className="font-mono text-xs" placeholder={"sku,qty\nTSHIRT-RED-M,25\nTSHIRT-RED-L,10"} />
              <div className="flex gap-2">
                <Button size="sm" variant="secondary" loading={pending} disabled={!csv.trim()} onClick={() => runCsv(false)}>Validate</Button>
                <Button size="sm" variant="primary" loading={pending} disabled={!csv.trim()} onClick={() => runCsv(true)}>Apply</Button>
              </div>
              {csvReport.length > 0 && (
                <Alert tone="info" title={csvReport[0]}>
                  {csvReport.length > 1 && <ul className="mt-1 list-disc pl-4 text-xs">{csvReport.slice(1).map((l, i) => <li key={i}>{l}</li>)}</ul>}
                </Alert>
              )}
            </div>
          </CardBody>
        </Card>
      )}
    </div>
  );
}
