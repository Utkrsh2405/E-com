"use client";

import { useEffect, useRef, useState } from "react";
import { getVariantHistory } from "@/lib/inventory/actions";
import { Alert, Badge, Button } from "@/components/ui";
import type { InvRow } from "./inventory-table";

type Entry = { id: string; at: string; delta: number; after: number | null; reason: string; note: string | null; by: string };

export function HistoryDrawer({ row, onClose }: { row: InvRow; onClose: () => void }) {
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [err, setErr] = useState("");
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let live = true;
    getVariantHistory(row.id)
      .then((e) => { if (live) setEntries(e); })
      .catch(() => { if (live) setErr("Could not load history"); });
    return () => { live = false; };
  }, [row.id]);

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    panel.current?.querySelector<HTMLElement>("button")?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("keydown", onKey); prev?.focus(); };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={panel} role="dialog" aria-modal="true" aria-label={`Stock history for ${row.sku}`} className="flex h-full w-full max-w-md flex-col border-l border-border bg-surface shadow-2xl">
        <div className="flex items-start gap-3 border-b border-border p-4">
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-base font-semibold">Stock history</h2>
            <p className="truncate text-sm text-muted">{row.productTitle}{row.title ? ` - ${row.title}` : ""}</p>
            <p className="font-mono text-xs text-muted">{row.sku} - on hand {row.stock}</p>
          </div>
          <Button variant="ghost" size="sm" onClick={onClose}>Close</Button>
        </div>
        <div className="min-h-0 flex-1 overflow-auto">
          {err && <Alert tone="danger" className="m-4">{err}</Alert>}
          {!entries && !err && <p className="p-6 text-center text-sm text-muted">Loading…</p>}
          {entries && entries.length === 0 && <p className="p-6 text-center text-sm text-muted">No adjustments recorded yet.</p>}
          <ol className="divide-y divide-border">
            {entries?.map((e) => (
              <li key={e.id} className="px-4 py-3 text-sm">
                <div className="flex items-center gap-2">
                  <span className={`font-semibold tabular-nums ${e.delta < 0 ? "text-danger" : "text-success"}`}>{e.delta > 0 ? `+${e.delta}` : e.delta}</span>
                  <Badge tone="neutral">{e.reason}</Badge>
                  <span className="ml-auto text-xs tabular-nums text-muted">{e.after !== null ? `now ${e.after}` : ""}</span>
                </div>
                {e.note && <p className="mt-1 text-muted">{e.note}</p>}
                <p className="mt-1 text-xs text-muted">{e.by} - <time dateTime={e.at}>{new Date(e.at).toLocaleString()}</time></p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
}
