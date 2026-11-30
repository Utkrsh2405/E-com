"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { Button, Input, Select } from "@/components/ui";
import { PAGE_SIZES, toQuery, type ListParams } from "@/lib/products/list-params";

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
  const raw = useSyncExternalStore(subscribe, snapshot, () => "[]");
  const views = useMemo(() => parseViews(raw), [raw]);

  const current = toQuery({ ...params, page: undefined, size: params.size === 25 ? undefined : params.size, sort: params.sort === "updated" ? undefined : params.sort, dir: undefined });
  const go = (patch: Partial<ListParams>) => router.push(`/admin/products${toQuery({ ...params, ...patch, page: 1, sort: (patch.sort ?? params.sort) === "updated" ? undefined : (patch.sort ?? params.sort) })}`);
  const hasFilter = !!(params.q || params.status || params.vendor || params.type || params.tag || params.collection || params.stock || params.images);

  const sel = (name: keyof ListParams, label: string, options: { v: string; l: string }[], w = "w-36") => (
    <Select aria-label={label} value={String(params[name])} onChange={(e) => go({ [name]: e.target.value } as Partial<ListParams>)} className={`h-9 ${w}`}>
      <option value="">{label}</option>
      {options.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}
    </Select>
  );

  return (
    <div className="mb-4 space-y-3">
      {views.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-muted">Saved views:</span>
          <button type="button" onClick={() => router.push("/admin/products")} className={`rounded-full border px-2.5 py-1 ${!current ? "border-accent text-accent" : "border-border hover:bg-surface-muted"}`}>All</button>
          {views.map((v) => (
            <span key={v.name} className={`inline-flex items-center rounded-full border ${v.query === current ? "border-accent text-accent" : "border-border"}`}>
              <button type="button" className="px-2.5 py-1 hover:underline" onClick={() => router.push(`/admin/products${v.query}`)}>{v.name}</button>
              <button type="button" aria-label={`Delete view ${v.name}`} className="pr-2 text-muted hover:text-danger" onClick={() => { writeViews(views.filter((x) => x.name !== v.name)); }}>x</button>
            </span>
          ))}
        </div>
      )}
      <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); go({ q: q.trim() }); }} role="search">
        <Input aria-label="Search products" placeholder="Search title, SKU, vendor, tag, PID" value={q} onChange={(e) => setQ(e.target.value)} className="h-9 w-full sm:w-72" maxLength={100} />
        <Button type="submit" variant="secondary" size="sm">Search</Button>
        {sel("status", "Status", [{ v: "ACTIVE", l: "Active" }, { v: "DRAFT", l: "Draft" }, { v: "ARCHIVED", l: "Archived" }], "w-28")}
        {facets.vendors.length > 0 && sel("vendor", "Vendor", facets.vendors.map((v) => ({ v, l: v })))}
        {facets.types.length > 0 && sel("type", "Type", facets.types.map((v) => ({ v, l: v })))}
        {facets.tags.length > 0 && sel("tag", "Tag", facets.tags.map((v) => ({ v, l: v })), "w-28")}
        {facets.collections.length > 0 && sel("collection", "Collection", facets.collections.map((c) => ({ v: c.id, l: c.title })))}
        {sel("stock", "Inventory", [{ v: "in", l: "In stock" }, { v: "low", l: "Low stock" }, { v: "out", l: "Out of stock" }], "w-32")}
        {sel("images", "Images", [{ v: "yes", l: "Has images" }, { v: "no", l: "No images" }], "w-32")}
        <Select aria-label="Page size" value={params.size} onChange={(e) => go({ size: Number(e.target.value) as ListParams["size"] })} className="h-9 w-24">
          {PAGE_SIZES.map((n) => <option key={n} value={n}>{n} / page</option>)}
        </Select>
        {hasFilter && (
          <>
            <Button type="button" variant="ghost" size="sm" onClick={() => router.push("/admin/products")}>Clear</Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => {
              const name = prompt("Name this view")?.trim().slice(0, 30);
              if (!name) return;
              const next = [...views.filter((v) => v.name !== name), { name, query: current }].slice(0, 20);
              writeViews(next);
            }}>Save view</Button>
          </>
        )}
      </form>
    </div>
  );
}
