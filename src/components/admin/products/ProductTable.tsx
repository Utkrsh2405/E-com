/* eslint-disable @next/next/no-img-element -- media hosts are admin-configured */
"use client";

import Link from "next/link";
import { useState } from "react";
import { Badge, TableWrap, Table, THead, TBody, Tr, Th, Td, cn } from "@/components/ui";
import type { BadgeTone } from "@/components/ui";
import { stockLevel, toQuery, type ListParams, type ProductSort } from "@/lib/products/list-params";
import { paiseToRupees } from "@/lib/products/schema";
import { BulkBar } from "./BulkBar";
import { QuickCell } from "./QuickCell";

export type ProductRowDTO = {
  id: string;
  title: string;
  slug: string;
  status: string;
  vendor: string | null;
  productType: string | null;
  tags: string[];
  thumb: string | null;
  thumbAlt: string;
  imageCount: number;
  updatedAt: string;
  variants: { id: string; sku: string; pricePaise: number; stock: number }[];
};

const statusTone = (s: string): BadgeTone => (s === "ACTIVE" ? "success" : s === "ARCHIVED" ? "warning" : "neutral");
const stockTone: Record<string, BadgeTone> = { out: "danger", low: "warning", ok: "success" };

function SortTh({ label, sort, params, className }: { label: string; sort: ProductSort; params: ListParams; className?: string }) {
  const active = params.sort === sort;
  const dir = active && params.dir === "asc" ? "desc" : "asc";
  const href = `/admin/products${toQuery({ ...params, sort, dir, page: 1 })}`;
  return (
    <Th className={className} aria-sort={active ? (params.dir === "asc" ? "ascending" : "descending") : "none"}>
      <Link href={href} className="inline-flex items-center gap-1 hover:text-text">
        {label}<span aria-hidden="true" className={cn("text-[10px]", !active && "opacity-30")}>{active ? (params.dir === "asc" ? "▲" : "▼") : "↕"}</span>
      </Link>
    </Th>
  );
}

export function ProductTable({ rows, total, params, collections, canWrite }: {
  rows: ProductRowDTO[];
  total: number;
  params: ListParams;
  collections: { id: string; title: string }[];
  canWrite: boolean;
}) {
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [allMatching, setAllMatching] = useState(false);
  const [override, setOverride] = useState<Record<string, { price?: number; stock?: number }>>({});
  const pageAll = rows.length > 0 && rows.every((r) => sel.has(r.id));

  const clear = () => { setSel(new Set()); setAllMatching(false); };
  const toggle = (id: string) => { setAllMatching(false); setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; }); };

  async function exportCsv() {
    const body = allMatching
      ? { filter: { q: params.q, status: params.status, vendor: params.vendor, type: params.type, tag: params.tag, collection: params.collection, stock: params.stock, images: params.images } }
      : { ids: [...sel] };
    const r = await fetch("/admin/products/export", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (!r.ok) { alert("Export failed"); return; }
    const url = URL.createObjectURL(await r.blob());
    const a = document.createElement("a");
    a.href = url;
    a.download = `products-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div>
      {sel.size > 0 && canWrite && (
        <BulkBar
          ids={[...sel]}
          allMatching={allMatching}
          total={total}
          filter={{ q: params.q, status: params.status, vendor: params.vendor, type: params.type, tag: params.tag, collection: params.collection, stock: params.stock, images: params.images }}
          collections={collections}
          onDone={clear}
          onExport={() => void exportCsv()}
          onClear={clear}
        />
      )}
      {pageAll && !allMatching && total > rows.length && (
        <p className="mb-2 text-sm text-muted">
          All {rows.length} products on this page are selected.{" "}
          <button type="button" className="text-accent underline" onClick={() => setAllMatching(true)}>Select all {total} matching (max 500 per action)</button>
        </p>
      )}
      <TableWrap>
        <Table>
          <THead>
            <Tr className="hover:bg-transparent">
              {canWrite && <Th className="w-8"><input type="checkbox" aria-label="Select all on page" className="accent-[var(--accent)]" checked={pageAll} onChange={(e) => { setAllMatching(false); setSel(e.target.checked ? new Set(rows.map((r) => r.id)) : new Set()); }} /></Th>}
              <Th className="w-14"><span className="sr-only">Image</span></Th>
              <SortTh label="Product" sort="title" params={params} />
              <SortTh label="Status" sort="status" params={params} />
              <SortTh label="Inventory" sort="stock" params={params} className="text-right" />
              <SortTh label="Price" sort="price" params={params} className="text-right" />
              <SortTh label="Vendor" sort="vendor" params={params} />
              <Th>Tags</Th>
              <SortTh label="Updated" sort="updated" params={params} />
            </Tr>
          </THead>
          <TBody>
            {rows.map((p) => {
              const single = p.variants.length === 1 ? p.variants[0] : null;
              const sum = p.variants.reduce((n, v) => n + v.stock, 0);
              const prices = p.variants.map((v) => v.pricePaise);
              const min = prices.length ? Math.min(...prices) : 0;
              const max = prices.length ? Math.max(...prices) : 0;
              const ov = override[p.id] ?? {};
              const stock = single ? (ov.stock ?? single.stock) : sum;
              const level = stockLevel(stock);
              return (
                <Tr key={p.id} className={cn(sel.has(p.id) && "bg-accent/5")}>
                  {canWrite && <Td><input type="checkbox" aria-label={`Select ${p.title}`} className="accent-[var(--accent)]" checked={sel.has(p.id)} onChange={() => toggle(p.id)} /></Td>}
                  <Td>
                    {p.thumb ? <img src={p.thumb} alt={p.thumbAlt} loading="lazy" className="h-10 w-10 rounded-md border border-border object-cover" /> : <div className="flex h-10 w-10 items-center justify-center rounded-md border border-dashed border-border text-[10px] text-muted" title="No image">none</div>}
                  </Td>
                  <Td className="min-w-56">
                    <Link href={`/admin/products/${p.id}`} className="font-medium text-text hover:text-accent hover:underline">{p.title}</Link>
                    <div className="text-xs text-muted">{p.variants.length > 1 ? `${p.variants.length} variants` : single?.sku}{p.productType ? ` - ${p.productType}` : ""}</div>
                  </Td>
                  <Td><Badge tone={statusTone(p.status)}>{p.status.charAt(0) + p.status.slice(1).toLowerCase()}</Badge></Td>
                  <Td className="text-right">
                    {single && canWrite ? (
                      <div className="flex items-center justify-end gap-2">
                        <QuickCell variantId={single.id} kind="stock" value={stock} onSaved={(v) => setOverride((o) => ({ ...o, [p.id]: { ...o[p.id], stock: v } }))} />
                        <Badge tone={stockTone[level]}>{level === "out" ? "Out" : level === "low" ? "Low" : "OK"}</Badge>
                      </div>
                    ) : (
                      <Badge tone={stockTone[level]}>{stock} in stock</Badge>
                    )}
                  </Td>
                  <Td className="whitespace-nowrap text-right tabular-nums">
                    {single && canWrite ? (
                      <div className="flex items-center justify-end gap-1"><span className="text-muted">₹</span><QuickCell variantId={single.id} kind="price" value={ov.price ?? single.pricePaise} onSaved={(v) => setOverride((o) => ({ ...o, [p.id]: { ...o[p.id], price: v } }))} /></div>
                    ) : prices.length ? (
                      `₹${paiseToRupees(min)}${max > min ? ` - ₹${paiseToRupees(max)}` : ""}`
                    ) : "-"}
                  </Td>
                  <Td className="text-muted">{p.vendor ?? "-"}</Td>
                  <Td className="max-w-40">
                    <div className="flex flex-wrap gap-1">
                      {p.tags.slice(0, 3).map((t) => <span key={t} className="rounded bg-surface-muted px-1.5 py-0.5 text-[11px] text-muted">{t}</span>)}
                      {p.tags.length > 3 && <span className="text-[11px] text-muted">+{p.tags.length - 3}</span>}
                    </div>
                  </Td>
                  <Td className="whitespace-nowrap text-xs text-muted">{new Date(p.updatedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}{p.imageCount === 0 && <div className="text-warning">No images</div>}</Td>
                </Tr>
              );
            })}
          </TBody>
        </Table>
      </TableWrap>
    </div>
  );
}
