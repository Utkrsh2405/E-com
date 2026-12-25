"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { hasActiveFilters, SORT_KEYS, SORT_LABELS, toCatalogQuery, type CatalogParams, type SortKey } from "@/lib/shop/catalog-params";
import type { Facets } from "@/lib/shop/catalog-engine";
import { isColorOption, swatchColor } from "@/lib/shop/swatch";
import { PriceRange } from "./PriceRange";

type Props = {
  basePath: string;
  params: CatalogParams;
  facets: Facets;
  total: number;
  currency: string;
  digits: number;
  defaultSort: SortKey;
  layout?: "sidebar" | "top";
  /** Server-rendered: active filter chips, product grid, pagination. */
  chips?: ReactNode;
  children: ReactNode;
};

const check = "h-4 w-4 rounded border-border-strong accent-[var(--accent)]";

export function CatalogShell({ basePath, params, facets, total, currency, digits, defaultSort, layout = "sidebar", chips, children }: Props) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [open, setOpen] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const sortKeys = SORT_KEYS.filter((k) => k !== "relevance" || params.q);

  const go = useCallback(
    (next: CatalogParams) => {
      const qs = toCatalogQuery({ ...next, page: 1 }, { defaultSort });
      start(() => router.push(qs ? `${basePath}?${qs}` : basePath, { scroll: false }));
    },
    [router, basePath, defaultSort],
  );

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);

  const toggle = (list: string[], v: string) => (list.some((x) => x.toLowerCase() === v.toLowerCase()) ? list.filter((x) => x.toLowerCase() !== v.toLowerCase()) : [...list, v]);
  const has = (list: string[], v: string) => list.some((x) => x.toLowerCase() === v.toLowerCase());
  const activeCount =
    params.vendors.length + params.types.length + params.tags.length + (params.min !== null || params.max !== null ? 1 : 0) + (params.inStock ? 1 : 0) + Object.values(params.options).reduce((n, v) => n + v.length, 0);

  const section = (title: string, body: ReactNode, openByDefault = true) => (
    <details open={openByDefault} className="group border-b border-border py-4">
      <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-medium">
        {title}
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4 shrink-0 text-muted transition-transform group-open:rotate-180" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
      </summary>
      <div className="mt-3 space-y-2">{body}</div>
    </details>
  );

  const list = (title: string, items: { value: string; count: number }[], selected: string[], key: "vendors" | "types" | "tags") =>
    items.length === 0
      ? null
      : section(
          title,
          <ul className="max-h-56 space-y-1.5 overflow-auto pr-1">
            {items.map((it) => (
              <li key={it.value}>
                <label className="flex cursor-pointer items-center gap-2 text-sm">
                  <input type="checkbox" className={check} checked={has(selected, it.value)} onChange={() => go({ ...params, [key]: toggle(selected, it.value) })} />
                  <span className="flex-1">{it.value}</span>
                  <span className="text-xs text-muted tabular-nums">{it.count}</span>
                </label>
              </li>
            ))}
          </ul>,
          key !== "tags",
        );

  const panel = (
    <div>
      {section(
        "Availability",
        <label className="flex cursor-pointer items-center gap-2 text-sm">
          <input type="checkbox" className={check} checked={params.inStock} onChange={() => go({ ...params, inStock: !params.inStock })} />
          <span className="flex-1">In stock only</span>
          <span className="text-xs text-muted tabular-nums">{facets.availability.in}</span>
        </label>,
      )}
      {facets.price && facets.price.max > facets.price.min &&
        section("Price", <PriceRange key={`${params.min}-${params.max}-${facets.price.min}-${facets.price.max}`} bounds={facets.price} min={params.min} max={params.max} currency={currency} digits={digits} onCommit={(min, max) => go({ ...params, min, max })} />)}
      {list("Brand", facets.vendors, params.vendors, "vendors")}
      {list("Product type", facets.types, params.types, "types")}
      {facets.options.map((o) =>
        section(
          o.name,
          <div className="flex flex-wrap gap-2">
            {o.values.map((v) => {
              const sel = has(params.options[o.name] ?? [], v.value);
              const next = () => {
                const cur = params.options[o.name] ?? [];
                const vals = toggle(cur, v.value);
                const options = { ...params.options };
                if (vals.length) options[o.name] = vals;
                else delete options[o.name];
                go({ ...params, options });
              };
              const color = isColorOption(o.name) ? swatchColor(v.value) : null;
              return color ? (
                <button key={v.value} type="button" onClick={next} aria-pressed={sel} aria-label={`${o.name}: ${v.value} (${v.count})`} title={v.value}
                  className={`h-8 w-8 rounded-full border-2 transition ${sel ? "border-text ring-2 ring-ring" : "border-border"}`} style={{ backgroundColor: color }} />
              ) : (
                <button key={v.value} type="button" onClick={next} aria-pressed={sel}
                  className={`min-w-10 rounded-lg border px-2.5 py-1 text-sm transition ${sel ? "border-accent bg-accent text-accent-foreground" : "border-border-strong hover:border-text"}`}>
                  {v.value}
                </button>
              );
            })}
          </div>,
        ),
      )}
      {list("Tags", facets.tags, params.tags, "tags")}
    </div>
  );

  return (
    <div>
      <div className="mb-6 flex items-center justify-between gap-3 border-b border-border pb-4">
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => setOpen(true)} className="inline-flex h-10 items-center gap-2 rounded-lg border border-border-strong bg-surface px-4 text-sm font-medium text-text shadow-card lg:hidden">
            Filters{activeCount > 0 && <span className="rounded-full bg-accent px-1.5 text-xs text-accent-foreground">{activeCount}</span>}
          </button>
          <p className="text-sm text-muted" role="status" aria-live="polite">
            {total.toLocaleString("en-IN")} {total === 1 ? "product" : "products"}
          </p>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <span className="text-muted max-sm:sr-only">Sort by</span>
          <select
            value={params.sort}
            onChange={(e) => go({ ...params, sort: e.target.value as SortKey })}
            className="h-10 rounded-lg border border-border-strong bg-surface px-3 text-sm text-text shadow-card"
          >
            {sortKeys.map((k) => (
              <option key={k} value={k}>
                {SORT_LABELS[k]}
              </option>
            ))}
          </select>
        </label>
      </div>
      {chips}
      <div className={layout === "sidebar" ? "grid gap-10 lg:grid-cols-[15rem_minmax(0,1fr)]" : ""}>
        {open && <div className="fixed inset-0 z-40 bg-black/50 lg:hidden" onClick={() => setOpen(false)} aria-hidden />}
        <aside
          aria-label="Filters"
          className={
            open
              ? "fixed inset-y-0 left-0 z-50 w-[88%] max-w-sm overflow-auto bg-surface p-4 shadow-xl lg:static lg:z-auto lg:w-auto lg:max-w-none lg:bg-transparent lg:p-0 lg:shadow-none"
              : "hidden lg:block"
          }
        >
          <div className="mb-2 flex items-center justify-between lg:hidden">
            <h2 className="text-base font-semibold">Filters</h2>
            <button ref={closeRef} type="button" onClick={() => setOpen(false)} className="rounded-lg px-2 py-1 text-sm underline">
              Close
            </button>
          </div>
          {panel}
          {hasActiveFilters(params) && (
            <button type="button" onClick={() => go({ ...params, min: null, max: null, vendors: [], types: [], tags: [], options: {}, inStock: false })} className="mt-4 text-sm underline">
              Clear all filters
            </button>
          )}
          <button type="button" onClick={() => setOpen(false)} className="mt-4 h-11 w-full rounded-lg bg-accent text-sm font-medium text-accent-foreground lg:hidden">
            Show {total} {total === 1 ? "product" : "products"}
          </button>
        </aside>
        <div className={pending ? "opacity-60 transition-opacity" : "transition-opacity"} aria-busy={pending}>
          {children}
        </div>
      </div>
    </div>
  );
}
