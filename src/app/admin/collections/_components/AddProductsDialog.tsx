/* eslint-disable @next/next/no-img-element -- media hosts are admin-configured */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getPickerFacets, resolveAllMatching, searchProductsForPicker, type PickerProduct } from "@/lib/collections/picker-actions";
import { Alert, Badge, Button, Input, Select } from "@/components/ui";
import type { ProductRef } from "./types";

type Facets = { vendors: string[]; types: string[]; tags: string[] };
const EMPTY: Facets = { vendors: [], types: [], tags: [] };

export function AddProductsDialog({ existing, onClose, onAdd }: { existing: Set<string>; onClose: () => void; onAdd: (items: ProductRef[]) => void }) {
  const [q, setQ] = useState("");
  const [vendor, setVendor] = useState("");
  const [type, setType] = useState("");
  const [tag, setTag] = useState("");
  const [status, setStatus] = useState<"" | "ACTIVE" | "DRAFT" | "ARCHIVED">("");
  const [facets, setFacets] = useState<Facets>(EMPTY);
  const [items, setItems] = useState<PickerProduct[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");
  const [sel, setSel] = useState<Map<string, ProductRef>>(new Map());
  const [note, setNote] = useState("");
  const panel = useRef<HTMLDivElement>(null);
  const seq = useRef(0);

  const filters = { q: q.trim(), vendor, type, tag, status };

  const load = useCallback(async (f: typeof filters, pg: number, reset: boolean) => {
    const my = ++seq.current;
    setLoading(true);
    setErr("");
    try {
      const r = await searchProductsForPicker(f, pg);
      if (my !== seq.current) return;
      if ("error" in r) return setErr(r.error);
      setItems((cur) => (reset ? r.items : [...cur, ...r.items]));
      setTotal(r.total);
      setHasMore(r.hasMore);
      setPage(pg);
    } catch {
      if (my === seq.current) setErr("Could not load products");
    } finally {
      if (my === seq.current) setLoading(false);
    }
  }, []);

  useEffect(() => { getPickerFacets().then(setFacets).catch(() => {}); }, []);
  useEffect(() => {
    const t = setTimeout(() => void load({ q: q.trim(), vendor, type, tag, status }, 1, true), q ? 300 : 0);
    return () => clearTimeout(t);
  }, [q, vendor, type, tag, status, load]);

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    panel.current?.querySelector<HTMLElement>("input")?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("keydown", onKey); prev?.focus(); };
  }, [onClose]);

  const selectable = items.filter((i) => !existing.has(i.id));
  const allOnPage = selectable.length > 0 && selectable.every((i) => sel.has(i.id));
  const toggle = (p: PickerProduct) =>
    setSel((m) => {
      const n = new Map(m);
      if (n.has(p.id)) n.delete(p.id);
      else n.set(p.id, { id: p.id, title: p.title, status: p.status, image: p.image });
      return n;
    });
  const togglePage = () =>
    setSel((m) => {
      const n = new Map(m);
      for (const p of selectable) {
        if (allOnPage) n.delete(p.id);
        else n.set(p.id, { id: p.id, title: p.title, status: p.status, image: p.image });
      }
      return n;
    });

  async function selectAllMatching() {
    setLoading(true);
    setNote("");
    try {
      const r = await resolveAllMatching(filters);
      if ("error" in r) return setErr(r.error);
      setSel((m) => {
        const n = new Map(m);
        for (const i of r.items) if (!existing.has(i.id)) n.set(i.id, { id: i.id, title: i.title });
        return n;
      });
      setNote(r.truncated ? "Selected the first 1,000 matching products." : `Selected all matching products not already in the collection.`);
    } catch {
      setErr("Could not select all matching products");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={panel} role="dialog" aria-modal="true" aria-label="Add products to collection" className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-xl border border-border bg-surface shadow-2xl">
        <div className="space-y-3 border-b border-border p-4">
          <div className="flex items-center gap-3">
            <h2 className="text-base font-semibold">Add products</h2>
            <Button type="button" variant="ghost" size="sm" className="ml-auto" onClick={onClose}>Close</Button>
          </div>
          <Input aria-label="Search products" placeholder="Search title, handle, SKU or PID" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Select aria-label="Vendor" value={vendor} onChange={(e) => setVendor(e.target.value)}>
              <option value="">All vendors</option>
              {facets.vendors.map((v) => <option key={v} value={v}>{v}</option>)}
            </Select>
            <Select aria-label="Product type" value={type} onChange={(e) => setType(e.target.value)}>
              <option value="">All types</option>
              {facets.types.map((v) => <option key={v} value={v}>{v}</option>)}
            </Select>
            <Select aria-label="Tag" value={tag} onChange={(e) => setTag(e.target.value)}>
              <option value="">All tags</option>
              {facets.tags.map((v) => <option key={v} value={v}>{v}</option>)}
            </Select>
            <Select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
              <option value="">Any status</option>
              <option value="ACTIVE">Active</option>
              <option value="DRAFT">Draft</option>
              <option value="ARCHIVED">Archived</option>
            </Select>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <label className="inline-flex items-center gap-2">
              <input type="checkbox" checked={allOnPage} onChange={togglePage} disabled={!selectable.length} />
              Select this page
            </label>
            {total > items.length && (
              <Button type="button" variant="ghost" size="sm" onClick={selectAllMatching} disabled={loading}>Select all {total} matching</Button>
            )}
            <span className="ml-auto text-xs text-muted">{total} match{total === 1 ? "" : "es"}</span>
          </div>
          {note && <p className="text-xs text-muted" role="status">{note}</p>}
        </div>

        <div className="min-h-0 flex-1 overflow-auto">
          {err && <Alert tone="danger" className="m-3">{err}</Alert>}
          {!loading && !err && items.length === 0 && <p className="py-10 text-center text-sm text-muted">No products found.</p>}
          <ul className="divide-y divide-border">
            {items.map((p) => {
              const inCol = existing.has(p.id);
              return (
                <li key={p.id}>
                  <label className={`flex cursor-pointer items-center gap-3 px-4 py-2 hover:bg-surface-muted ${inCol ? "opacity-60" : ""}`}>
                    <input type="checkbox" checked={inCol || sel.has(p.id)} disabled={inCol} onChange={() => toggle(p)} />
                    {p.image ? <img src={p.image} alt="" loading="lazy" className="h-9 w-9 rounded object-cover" /> : <span className="h-9 w-9 rounded bg-surface-muted" aria-hidden="true" />}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{p.title}</span>
                      <span className="block truncate text-xs text-muted">{[p.vendor, p.productType].filter(Boolean).join(" · ") || "-"}</span>
                    </span>
                    {inCol && <Badge tone="info">In collection</Badge>}
                    {p.status !== "ACTIVE" && <Badge tone={p.status === "ARCHIVED" ? "warning" : "neutral"}>{p.status}</Badge>}
                  </label>
                </li>
              );
            })}
          </ul>
          {hasMore && (
            <div className="p-3 text-center">
              <Button type="button" variant="secondary" size="sm" loading={loading} onClick={() => void load(filters, page + 1, false)}>Load more</Button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 border-t border-border p-3">
          <span className="text-sm text-muted" aria-live="polite">{sel.size} selected</span>
          <Button type="button" variant="ghost" size="sm" onClick={() => setSel(new Map())} disabled={!sel.size}>Clear</Button>
          <Button type="button" variant="primary" className="ml-auto" disabled={!sel.size} onClick={() => { onAdd([...sel.values()]); onClose(); }}>
            Add {sel.size || ""} product{sel.size === 1 ? "" : "s"}
          </Button>
        </div>
      </div>
    </div>
  );
}
