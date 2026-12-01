/* eslint-disable @next/next/no-img-element -- media hosts are admin-configured */
"use client";

import { useMemo, useState, useTransition } from "react";
import { moveItem } from "@/lib/collections/order";
import { computeSortedOrder } from "@/lib/collections/picker-actions";
import { SORTS, SORT_LABEL, type CollectionSort } from "@/lib/collections/rules";
import { Alert, Badge, Button, Card, CardBody, CardHeader, Select } from "@/components/ui";
import { AddProductsDialog } from "./AddProductsDialog";
import { PasteAdder } from "./PasteAdder";
import { iconBtn, type ProductRef } from "./types";

export function ProductsManager({
  products, onProducts, pinned, onPinned, sort, onSort,
}: {
  products: ProductRef[];
  onProducts: (p: ProductRef[]) => void;
  pinned: string[];
  onPinned: (ids: string[]) => void;
  sort: CollectionSort;
  onSort: (s: CollectionSort) => void;
}) {
  const [open, setOpen] = useState(false);
  const [showPaste, setShowPaste] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState("");
  const existing = useMemo(() => new Set(products.map((p) => p.id)), [products]);
  const pinnedSet = new Set(pinned);

  const add = (items: ProductRef[]) => {
    const fresh = items.filter((i) => !existing.has(i.id));
    if (fresh.length) onProducts([...products, ...fresh]);
  };
  const move = (from: number, to: number) => onProducts(moveItem(products, from, to));
  const remove = (id: string) => {
    onProducts(products.filter((p) => p.id !== id));
    if (pinnedSet.has(id)) onPinned(pinned.filter((x) => x !== id));
  };
  const togglePin = (id: string) => onPinned(pinnedSet.has(id) ? pinned.filter((x) => x !== id) : [...pinned, id].slice(0, 100));

  function applySort() {
    setMsg("");
    start(async () => {
      const r = await computeSortedOrder({ ids: products.map((p) => p.id), sort, pinned });
      if ("error" in r) return setMsg(r.error);
      const by = new Map(products.map((p) => [p.id, p]));
      onProducts(r.ids.flatMap((id) => (by.has(id) ? [by.get(id)!] : [])));
      setMsg(`Reordered by "${SORT_LABEL[sort]}". Switch sorting to Manually to keep this exact order.`);
    });
  }

  return (
    <Card>
      <CardHeader
        title={`Products (${products.length})`}
        description="Drag to reorder (or use the arrows). Pinned products always lead."
        actions={
          <div className="flex gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={() => setShowPaste((v) => !v)} aria-expanded={showPaste}>Paste SKUs</Button>
            <Button type="button" variant="primary" size="sm" onClick={() => setOpen(true)}>Add products</Button>
          </div>
        }
      />
      <CardBody className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="coll-sort" className="text-sm text-muted">Sort</label>
          <Select id="coll-sort" value={sort} onChange={(e) => onSort(e.target.value as CollectionSort)} className="w-auto min-w-44">
            {SORTS.map((s) => <option key={s} value={s}>{SORT_LABEL[s]}</option>)}
          </Select>
          {sort !== "manual" && (
            <Button type="button" variant="ghost" size="sm" loading={pending} onClick={applySort} disabled={products.length < 2}>Apply to manual order</Button>
          )}
        </div>
        {sort !== "manual" && (
          <Alert tone="info">The storefront shows this collection sorted by <strong>{SORT_LABEL[sort]}</strong> (pinned first). The list below is the manual order.</Alert>
        )}
        {msg && <p className="text-xs text-muted" role="status">{msg}</p>}
        {showPaste && <div className="rounded-lg border border-border p-3"><PasteAdder existingIds={products.map((p) => p.id)} onAdd={add} /></div>}

        <ol className="divide-y divide-border overflow-hidden rounded-lg border border-border" aria-label="Collection products">
          {products.map((p, i) => (
            <li
              key={p.id}
              draggable
              onDragStart={(e) => { setDragId(p.id); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", p.id); }}
              onDragOver={(e) => { if (dragId) { e.preventDefault(); setOverId(p.id); } }}
              onDragLeave={() => setOverId((o) => (o === p.id ? null : o))}
              onDrop={(e) => {
                e.preventDefault();
                const from = products.findIndex((x) => x.id === dragId);
                if (from >= 0) move(from, i);
                setDragId(null);
                setOverId(null);
              }}
              onDragEnd={() => { setDragId(null); setOverId(null); }}
              className={`flex items-center gap-2 bg-surface px-2 py-1.5 text-sm ${dragId === p.id ? "opacity-40" : ""} ${overId === p.id && dragId !== p.id ? "border-t-2 border-t-accent" : ""}`}
            >
              <span className="cursor-grab select-none px-1 text-muted" aria-hidden="true" title="Drag to reorder">⠿</span>
              <span className="w-6 text-xs tabular-nums text-muted">{i + 1}</span>
              {p.image ? <img src={p.image} alt="" loading="lazy" className="h-8 w-8 rounded object-cover" /> : <span className="h-8 w-8 rounded bg-surface-muted" aria-hidden="true" />}
              <span className="min-w-0 flex-1 truncate">{p.title}</span>
              {p.status && p.status !== "ACTIVE" && <Badge tone={p.status === "ARCHIVED" ? "warning" : "neutral"}>{p.status}</Badge>}
              <button type="button" className={`${iconBtn} ${pinnedSet.has(p.id) ? "text-accent" : ""}`} onClick={() => togglePin(p.id)} aria-pressed={pinnedSet.has(p.id)} aria-label={pinnedSet.has(p.id) ? `Unpin ${p.title}` : `Pin ${p.title} to top`} title="Pin to top">📌</button>
              <button type="button" className={iconBtn} onClick={() => move(i, 0)} disabled={i === 0} aria-label={`Move ${p.title} to top`} title="Move to top">⤒</button>
              <button type="button" className={iconBtn} onClick={() => move(i, i - 1)} disabled={i === 0} aria-label={`Move ${p.title} up`}>↑</button>
              <button type="button" className={iconBtn} onClick={() => move(i, i + 1)} disabled={i === products.length - 1} aria-label={`Move ${p.title} down`}>↓</button>
              <button type="button" className={`${iconBtn} hover:text-danger`} onClick={() => remove(p.id)} aria-label={`Remove ${p.title}`}>✕</button>
            </li>
          ))}
          {!products.length && <li className="px-3 py-8 text-center text-sm text-muted">No products yet. Use “Add products” or paste SKUs.</li>}
        </ol>
        {products.length > 0 && (
          <Button type="button" variant="ghost" size="sm" className="text-danger" onClick={() => { if (confirm(`Remove all ${products.length} products from this collection? (applies on save)`)) { onProducts([]); onPinned([]); } }}>
            Remove all
          </Button>
        )}
      </CardBody>
      {open && <AddProductsDialog existing={existing} onClose={() => setOpen(false)} onAdd={add} />}
    </Card>
  );
}
