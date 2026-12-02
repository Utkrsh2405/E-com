"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, Input, Select } from "@/components/ui";
import { bulkUpdateProducts } from "@/lib/products/bulk-actions";
import { parseTagInput } from "@/lib/products/tags";
import type { ProductFilters } from "@/lib/products/list-params";

type Op =
  | "status:ACTIVE" | "status:DRAFT" | "status:ARCHIVED" | "addTags" | "removeTags" | "addToCollection" | "removeFromCollection"
  | "vendor" | "productType" | "duplicate" | "delete";

const LABELS: [Op, string][] = [
  ["status:ACTIVE", "Set status: Active"], ["status:DRAFT", "Set status: Draft"], ["status:ARCHIVED", "Archive"],
  ["addTags", "Add tags"], ["removeTags", "Remove tags"], ["addToCollection", "Add to collection"], ["removeFromCollection", "Remove from collection"],
  ["vendor", "Change vendor"], ["productType", "Change product type"], ["duplicate", "Duplicate"], ["delete", "Delete permanently"],
];

export function BulkBar({ ids, allMatching, total, filter, collections, onDone, onExport, onClear }: {
  ids: string[];
  allMatching: boolean;
  total: number;
  filter: ProductFilters;
  collections: { id: string; title: string }[];
  onDone: () => void;
  onExport: () => void;
  onClear: () => void;
}) {
  const router = useRouter();
  const [op, setOp] = useState<Op>("status:ACTIVE");
  const [text, setText] = useState("");
  const [col, setCol] = useState("");
  const [pending, start] = useTransition();
  const [res, setRes] = useState<{ ok: boolean; msg: string } | null>(null);
  const count = allMatching ? Math.min(total, 500) : ids.length;

  function run() {
    setRes(null);
    let operation: Parameters<typeof bulkUpdateProducts>[1];
    if (op.startsWith("status:")) operation = { kind: "status", status: op.slice(7) as "ACTIVE" | "DRAFT" | "ARCHIVED" };
    else if (op === "addTags" || op === "removeTags") {
      const tags = parseTagInput(text);
      if (!tags.length) return setRes({ ok: false, msg: "Enter at least one tag (comma separated)" });
      operation = { kind: op, tags };
    } else if (op === "addToCollection" || op === "removeFromCollection") {
      if (!col) return setRes({ ok: false, msg: "Choose a collection" });
      operation = { kind: op, collectionId: col };
    } else if (op === "vendor") operation = { kind: "vendor", vendor: text };
    else if (op === "productType") operation = { kind: "productType", productType: text };
    else operation = op === "delete" ? { kind: "delete" } : { kind: "duplicate" };

    const msg =
      op === "delete" ? `Permanently delete ${count} product(s)? Products with orders are skipped. This cannot be undone.`
        : op === "status:ARCHIVED" ? `Archive ${count} product(s)?`
        : allMatching ? `Apply to ${count} matching products?` : null;
    if (msg && !confirm(msg)) return;

    start(async () => {
      try {
        const r = await bulkUpdateProducts(allMatching ? { filter } : { ids }, operation);
        setRes(r.ok ? { ok: true, msg: r.message } : { ok: false, msg: r.error });
        if (r.ok) { onDone(); router.refresh(); }
      } catch {
        setRes({ ok: false, msg: "Bulk action failed" });
      }
    });
  }

  const needsText = op === "addTags" || op === "removeTags" || op === "vendor" || op === "productType";
  const needsCol = op === "addToCollection" || op === "removeFromCollection";
  return (
    <div className="sticky top-2 z-20 mb-3 space-y-2 rounded-xl border border-accent/40 bg-surface p-3 shadow-lg motion-safe:animate-[bulk-in_.18s_ease-out]" role="region" aria-label="Bulk actions">
      <style>{"@keyframes bulk-in{from{opacity:0;transform:translateY(-8px)}to{opacity:1;transform:none}}"}</style>
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-accent-soft px-2.5 py-1 text-sm font-medium">{count} selected</span>
        <Select aria-label="Bulk action" value={op} onChange={(e) => { setOp(e.target.value as Op); setText(""); }} className="h-9 w-56">
          {LABELS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </Select>
        {needsText && <Input aria-label="Value" value={text} onChange={(e) => setText(e.target.value)} placeholder={op.includes("Tags") ? "tag1, tag2" : "New value (blank clears)"} className="h-9 w-56" maxLength={200} />}
        {needsCol && (
          <Select aria-label="Collection" value={col} onChange={(e) => setCol(e.target.value)} className="h-9 w-56">
            <option value="">Choose collection</option>
            {collections.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
          </Select>
        )}
        <Button type="button" size="sm" variant={op === "delete" ? "danger" : "primary"} loading={pending} onClick={run}>Apply</Button>
        <Button type="button" size="sm" variant="secondary" onClick={onExport}>Export CSV</Button>
        <Button type="button" size="sm" variant="ghost" className="ml-auto" onClick={onClear}>Clear selection</Button>
      </div>
      {res && <Alert tone={res.ok ? "success" : "danger"}>{res.msg}</Alert>}
    </div>
  );
}
