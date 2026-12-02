"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { Button, Input, Select } from "@/components/ui";
import { PAGE_SIZES, toQuery, type ListParams, type ProductFilters } from "@/lib/products/list-params";

type Facets = { vendors: string[]; types: string[]; tags: string[]; collections: { id: string; title: string }[] };
type View = { name: string; query: string };
const KEY = "admin:product-views";

const listeners = new Set<() => void>();
const subscribe = (cb: () => void) => { listeners.add(cb); window.addEventListener("storage", cb); return () => { listeners.delete(cb); window.removeEventListener("storage", cb); }; };
const snapshot = () => { try { return localStorage.getItem(KEY) ?? "[]"; } catch { return "[]"; } };

function parseViews(raw: string): View[] {
  try {
    const v = JSON.parse(raw) as unknown;
    return Array.isArray(v) ? v.filter((x): x is View => !!x && typeof x.name === "string" && typeof x.query === "string").slice(0, 20) : [];
  } catch {
    return [];
  }
}
function writeViews(v: View[]) {
  try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* storage unavailable */ }
  listeners.forEach((l) => l());
}

/** Filters + saved views (localStorage). Navigation is URL-driven so the list stays server-rendered. */
export function ListToolbar({ params, facets }: { params: ListParams; facets: Facets }) {
  const router = useRouter();
  const [q, setQ] = useState(params.q);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<ProductFilters>(params);
  const panelRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const focusTrigger = () => panelRef.current?.querySelector<HTMLElement>(":scope > button")?.focus();
  const raw = useSyncExternalStore(subscribe, snapshot, () => "[]");
  const views = useMemo(() => parseViews(raw), [raw]);

  const current = toQuery({ ...params, page: undefined, size: params.size === 25 ? undefined : params.size, sort: params.sort === "updated" ? undefined : params.sort, dir: params.dir === (params.sort === "title" || params.sort === "vendor" ? "asc" : "desc") ? undefined : params.dir });
  const go = (patch: Partial<ListParams>) => router.push(`/admin/products${toQuery({ ...params, q: q.trim(), ...patch, page: 1, sort: (patch.sort ?? params.sort) === "updated" ? undefined : (patch.sort ?? params.sort) })}`);

  const KEYS = ["status", "vendor", "type", "tag", "collection", "stock", "images"] as const;
  const labelOf = (k: (typeof KEYS)[number], v: string) => (k === "collection" ? facets.collections.find((c) => c.id === v)?.title ?? v : k === "stock" ? ({ in: "In stock", low: "Low stock", out: "Out of stock" } as Record<string, string>)[v] ?? v : k === "images" ? (v === "yes" ? "Has images" : "No images") : k === "status" ? v.charAt(0) + v.slice(1).toLowerCase() : v);
  const chips = KEYS.filter((k) => params[k]);

  useEffect(() => {
    if (!open) return;
    dialogRef.current?.querySelector<HTMLElement>("select,button")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setOpen(false); focusTrigger(); return; }
      if (e.key !== "Tab" || !dialogRef.current) return;
      const f = dialogRef.current.querySelectorAll<HTMLElement>("select,button:not([disabled])");
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    const onDown = (e: MouseEvent) => { if (panelRef.current && !panelRef.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("mousedown", onDown); };
  }, [open]);

  const field = (k: (typeof KEYS)[number], label: string, options: { v: string; l: string }[]) => (
    <label className="block text-xs font-medium text-muted">
      {label}
      <Select value={draft[k]} onChange={(e) => setDraft((d) => ({ ...d, [k]: e.target.value }))} className="mt-1 h-9 w-full text-sm font-normal text-text">
        <option value="">Any</option>
        {options.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}
      </Select>
    </label>
  );
  const sortValue = `${params.sort}:${params.dir}`;
  const SORTS_UI: [string, string][] = [["updated:desc", "Recently updated"], ["created:desc", "Newest"], ["title:asc", "Title A-Z"], ["title:desc", "Title Z-A"], ["price:asc", "Price low-high"], ["price:desc", "Price high-low"], ["stock:asc", "Stock low-high"], ["stock:desc", "Stock high-low"], ["status:asc", "Status"], ["vendor:asc", "Vendor A-Z"]];
  const sortOptions = SORTS_UI.some(([v]) => v === sortValue) ? SORTS_UI : [...SORTS_UI, [sortValue, `${params.sort} (${params.dir})`] as [string, string]];

  return (
    <div className="mb-4 space-y-2.5">
      {views.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-muted">Views</span>
          <button type="button" onClick={() => router.push("/admin/products")} className={`rounded-full border px-2.5 py-1 ${!current ? "border-accent text-accent" : "border-border hover:bg-surface-muted"}`}>All</button>
          {views.map((v) => (
            <span key={v.name} className={`inline-flex items-center rounded-full border ${v.query === current ? "border-accent text-accent" : "border-border"}`}>
              <button type="button" className="px-2.5 py-1 hover:underline" onClick={() => router.push(`/admin/products${v.query}`)}>{v.name}</button>
              <button type="button" aria-label={`Delete view ${v.name}`} className="pr-2 text-muted hover:text-danger" onClick={() => { writeViews(views.filter((x) => x.name !== v.name)); }}>x</button>
            </span>
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <form className="relative min-w-0 flex-1 basis-64" onSubmit={(e) => { e.preventDefault(); go({ q: q.trim() }); }} role="search">
          <svg aria-hidden="true" viewBox="0 0 20 20" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="9" cy="9" r="6" /><path d="m14 14 4 4" strokeLinecap="round" /></svg>
          <Input aria-label="Search products" placeholder="Search title, SKU, vendor, tag, PID" value={q} onChange={(e) => setQ(e.target.value)} className="h-10 w-full pl-9" maxLength={100} />
        </form>
        <div className="relative" ref={panelRef}>
          <Button type="button" variant="secondary" aria-expanded={open} aria-haspopup="dialog" onClick={() => { setDraft(params); setOpen((o) => !o); }} className="h-10">
            Filters
            {chips.length > 0 && <span className="ml-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1 text-[11px] text-accent-foreground">{chips.length}</span>}
          </Button>
          {open && (
            <div ref={dialogRef} role="dialog" aria-label="Filters" className="fixed inset-x-4 bottom-4 z-30 rounded-xl border border-border bg-surface p-4 shadow-lg sm:absolute sm:inset-x-auto sm:bottom-auto sm:left-0 sm:mt-2 sm:w-[22rem]">
              <div className="grid grid-cols-2 gap-3">
                {field("status", "Status", [{ v: "ACTIVE", l: "Active" }, { v: "DRAFT", l: "Draft" }, { v: "ARCHIVED", l: "Archived" }])}
                {field("stock", "Stock", [{ v: "in", l: "In stock" }, { v: "low", l: "Low stock" }, { v: "out", l: "Out of stock" }])}
                {facets.vendors.length > 0 && field("vendor", "Vendor", facets.vendors.map((v) => ({ v, l: v })))}
                {facets.types.length > 0 && field("type", "Type", facets.types.map((v) => ({ v, l: v })))}
                {facets.tags.length > 0 && field("tag", "Tag", facets.tags.map((v) => ({ v, l: v })))}
                {facets.collections.length > 0 && field("collection", "Collection", facets.collections.map((c) => ({ v: c.id, l: c.title })))}
                {field("images", "Images", [{ v: "yes", l: "Has images" }, { v: "no", l: "No images" }])}
              </div>
              <div className="mt-4 flex items-center justify-between gap-2 border-t border-border pt-3">
                <Button type="button" variant="ghost" size="sm" onClick={() => { setOpen(false); focusTrigger(); go({ status: "", vendor: "", type: "", tag: "", collection: "", stock: "", images: "" }); }}>Clear</Button>
                <Button type="button" size="sm" variant="primary" onClick={() => { setOpen(false); focusTrigger(); go({ status: draft.status, vendor: draft.vendor, type: draft.type, tag: draft.tag, collection: draft.collection, stock: draft.stock, images: draft.images }); }}>Apply</Button>
              </div>
            </div>
          )}
        </div>
        <Select aria-label="Sort" value={sortValue} onChange={(e) => { const [sort, dir] = e.target.value.split(":"); go({ sort: sort as ListParams["sort"], dir: dir as ListParams["dir"] }); }} className="h-10 w-40">
          {sortOptions.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </Select>
        <Select aria-label="Page size" value={params.size} onChange={(e) => go({ size: Number(e.target.value) as ListParams["size"] })} className="h-10 w-24">
          {PAGE_SIZES.map((n) => <option key={n} value={n}>{n} / page</option>)}
        </Select>
      </div>
      {(chips.length > 0 || params.q) && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {params.q && <Chip label={`Search: ${params.q}`} onRemove={() => { setQ(""); go({ q: "" }); }} />}
          {chips.map((k) => <Chip key={k} label={`${k}: ${labelOf(k, params[k])}`} onRemove={() => go({ [k]: "" } as Partial<ListParams>)} />)}
          <button type="button" className="px-1.5 text-muted hover:text-text" onClick={() => router.push("/admin/products")}>Clear all</button>
          <button type="button" className="px-1.5 text-muted hover:text-text" onClick={() => {
            const name = prompt("Name this view")?.trim().slice(0, 30);
            if (!name) return;
            writeViews([...views.filter((v) => v.name !== name), { name, query: current }].slice(0, 20));
          }}>Save view</button>
        </div>
      )}
    </div>
  );
}

function Chip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft py-0.5 pl-2.5 pr-1 text-text">
      {label}
      <button type="button" aria-label={`Remove ${label}`} onClick={onRemove} className="flex h-4 w-4 items-center justify-center rounded-full text-muted hover:bg-surface-muted hover:text-text">&times;</button>
    </span>
  );
}
