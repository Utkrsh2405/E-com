"use client";

import { useState, useTransition } from "react";
import { resolveBulkPaste } from "@/lib/collections/picker-actions";
import type { BulkAddReport } from "@/lib/collections/order";
import { Alert, Button, Textarea } from "@/components/ui";
import type { ProductRef } from "./types";

export function PasteAdder({ existingIds, onAdd }: { existingIds: string[]; onAdd: (items: ProductRef[]) => void }) {
  const [text, setText] = useState("");
  const [pending, start] = useTransition();
  const [report, setReport] = useState<BulkAddReport | null>(null);
  const [addedCount, setAddedCount] = useState(0);
  const [error, setError] = useState("");

  function run() {
    setError("");
    setReport(null);
    start(async () => {
      try {
        const r = await resolveBulkPaste(text, existingIds);
        if ("error" in r) return setError(r.error);
        onAdd(r.added);
        setAddedCount(r.added.length);
        setReport(r.report);
        if (!r.report.notFound.length) setText("");
      } catch {
        setError("Could not process the list");
      }
    });
  }

  return (
    <div className="space-y-3">
      <label htmlFor="paste-skus" className="block text-sm font-medium">Add by SKU, handle or PID</label>
      <Textarea id="paste-skus" rows={5} value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} className="font-mono text-xs"
        placeholder={"TSHIRT-RED-M\nblue-denim-jacket\nPID-000123"} />
      <div className="flex items-center gap-3">
        <Button type="button" variant="secondary" size="sm" loading={pending} disabled={!text.trim()} onClick={run}>Find and add</Button>
        <span className="text-xs text-muted">One per line, max 1,000. Changes apply when you save.</span>
      </div>
      {error && <Alert tone="danger">{error}</Alert>}
      {report && (
        <Alert tone={report.notFound.length ? "warning" : "success"} title={`${addedCount} added`}>
          <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs">
            {report.alreadyIn.length > 0 && <li>{report.alreadyIn.length} already in the collection</li>}
            {report.duplicates.length > 0 && <li>{report.duplicates.length} duplicate line{report.duplicates.length === 1 ? "" : "s"} ignored</li>}
            {report.notFound.length > 0 && (
              <li>
                {report.notFound.length} not found: <span className="font-mono">{report.notFound.slice(0, 20).join(", ")}{report.notFound.length > 20 ? ", …" : ""}</span>
              </li>
            )}
          </ul>
        </Alert>
      )}
    </div>
  );
}
