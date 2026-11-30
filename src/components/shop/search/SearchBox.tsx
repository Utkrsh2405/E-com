"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";

/* eslint-disable @next/next/no-img-element -- admin-configured media hosts */

type Suggest = {
  products: { id: string; title: string; slug: string; image: { url: string; alt: string | null } | null; price: string; compare: string | null; available: boolean }[];
  collections: { title: string; slug: string }[];
};

const RECENT_KEY = "recent-searches:v1";
const MAX_RECENT = 6;

function readRecent(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, MAX_RECENT) : [];
  } catch {
    return [];
  }
}
function saveRecent(q: string) {
  try {
    const next = [q, ...readRecent().filter((x) => x.toLowerCase() !== q.toLowerCase())].slice(0, MAX_RECENT);
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    /* storage blocked */
  }
}

type Item = { key: string; href: string; kind: "product" | "collection" | "recent" | "all" };

/** Header search with predictive results (debounced), keyboard navigation and recent searches. */
export function SearchBox({ className = "", placeholder = "Search products", autoFocus = false, id }: { className?: string; placeholder?: string; autoFocus?: boolean; id?: string }) {
  const router = useRouter();
  const uid = useId();
  const listId = `${uid}-list`;
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<Suggest | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);
  const [active, setActive] = useState(-1);
  const wrap = useRef<HTMLDivElement>(null);
  const term = q.trim();

  useEffect(() => {
    if (term.length < 2) return;
    const ctl = new AbortController();
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(term)}`, { signal: ctl.signal });
        if (!res.ok) throw new Error(String(res.status));
        setData((await res.json()) as Suggest);
        setError(false);
      } catch (e) {
        if ((e as Error).name !== "AbortError") setError(true);
      } finally {
        if (!ctl.signal.aborted) setLoading(false);
      }
    }, 220);
    return () => {
      clearTimeout(t);
      ctl.abort();
    };
  }, [term]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  const items: Item[] =
    term.length >= 2
      ? [
          ...(data?.collections ?? []).map((c) => ({ key: `c:${c.slug}`, href: `/collections/${c.slug}`, kind: "collection" as const })),
          ...(data?.products ?? []).map((p) => ({ key: `p:${p.id}`, href: `/products/${p.slug}`, kind: "product" as const })),
          ...(data && (data.products.length || data.collections.length) ? [{ key: "all", href: `/search?q=${encodeURIComponent(term)}`, kind: "all" as const }] : []),
        ]
      : recent.map((r) => ({ key: `r:${r}`, href: `/search?q=${encodeURIComponent(r)}`, kind: "recent" as const }));

  const go = (href: string, remember?: string) => {
    if (remember) saveRecent(remember);
    setOpen(false);
    setActive(-1);
    router.push(href);
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (!items.length) return;
      e.preventDefault();
      setOpen(true);
      setActive((a) => (e.key === "ArrowDown" ? (a + 1) % items.length : (a - 1 + items.length) % items.length));
    } else if (e.key === "Escape") {
      setOpen(false);
      setActive(-1);
    } else if (e.key === "Enter" && active >= 0 && items[active]) {
      e.preventDefault();
      go(items[active].href, items[active].kind === "recent" ? items[active].key.slice(2) : term.length >= 2 ? term : undefined);
    }
  };

  const showPanel = open && (term.length >= 2 || recent.length > 0);
  const activeId = active >= 0 && items[active] ? `${uid}-opt-${active}` : undefined;
  let idx = -1;

  return (
    <div ref={wrap} className={`relative ${className}`}>
      <form
        role="search"
        action="/search"
        onSubmit={(e) => {
          e.preventDefault();
          if (term) go(`/search?q=${encodeURIComponent(term)}`, term);
        }}
      >
        <label htmlFor={id ?? `${uid}-input`} className="sr-only">
          Search the store
        </label>
        <input
          id={id ?? `${uid}-input`}
          name="q"
          type="search"
          role="combobox"
          aria-expanded={showPanel}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={activeId}
          autoComplete="off"
          autoFocus={autoFocus}
          maxLength={100}
          value={q}
          placeholder={placeholder}
          onChange={(e) => {
            setQ(e.target.value);
            setActive(-1);
            setOpen(true);
          }}
          onFocus={() => {
            setRecent(readRecent());
            setOpen(true);
          }}
          onKeyDown={onKey}
          className="h-9 w-full rounded-md border border-border-strong bg-transparent px-3 text-sm placeholder:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-1"
        />
      </form>
      {showPanel && (
        <div id={listId} role="listbox" aria-label="Search suggestions" className="absolute left-0 right-0 top-full z-50 mt-1 max-h-[70vh] min-w-[18rem] overflow-auto rounded-lg border border-border bg-surface p-2 text-text shadow-xl sm:min-w-[24rem]">
          {term.length < 2 ? (
            <>
              <p className="px-2 pb-1 text-xs font-medium uppercase tracking-wide text-muted">Recent searches</p>
              {items.map((it) => {
                idx++;
                const label = it.key.slice(2);
                return (
                  <Link key={it.key} id={`${uid}-opt-${idx}`} role="option" aria-selected={idx === active} href={it.href} onClick={() => saveRecent(label)} className={`block rounded px-2 py-1.5 text-sm ${idx === active ? "bg-surface-muted" : "hover:bg-surface-muted"}`}>
                    {label}
                  </Link>
                );
              })}
            </>
          ) : error ? (
            <p className="px-2 py-3 text-sm text-danger">Search is unavailable right now. Press Enter to search.</p>
          ) : loading && !data ? (
            <p className="px-2 py-3 text-sm text-muted">Searching…</p>
          ) : data && !data.products.length && !data.collections.length ? (
            <p className="px-2 py-3 text-sm text-muted">No matches for &ldquo;{term}&rdquo;. Try a different word.</p>
          ) : (
            data && (
              <>
                {data.collections.length > 0 && <p className="px-2 pb-1 text-xs font-medium uppercase tracking-wide text-muted">Collections</p>}
                {data.collections.map((c) => {
                  idx++;
                  return (
                    <Link key={c.slug} id={`${uid}-opt-${idx}`} role="option" aria-selected={idx === active} href={`/collections/${c.slug}`} onClick={() => saveRecent(term)} className={`block rounded px-2 py-1.5 text-sm ${idx === active ? "bg-surface-muted" : "hover:bg-surface-muted"}`}>
                      {c.title}
                    </Link>
                  );
                })}
                {data.products.length > 0 && <p className="px-2 pb-1 pt-2 text-xs font-medium uppercase tracking-wide text-muted">Products</p>}
                {data.products.map((p) => {
                  idx++;
                  return (
                    <Link key={p.id} id={`${uid}-opt-${idx}`} role="option" aria-selected={idx === active} href={`/products/${p.slug}`} onClick={() => saveRecent(term)} className={`flex items-center gap-3 rounded px-2 py-1.5 ${idx === active ? "bg-surface-muted" : "hover:bg-surface-muted"}`}>
                      {p.image ? <img src={p.image.url} alt="" width={40} height={40} loading="lazy" className="h-10 w-10 rounded object-cover" /> : <span className="h-10 w-10 rounded bg-surface-muted" aria-hidden />}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm">{p.title}</span>
                        <span className="text-xs text-muted">
                          {p.available ? p.price : "Sold out"}
                          {p.available && p.compare && <s className="ml-1.5">{p.compare}</s>}
                        </span>
                      </span>
                    </Link>
                  );
                })}
                {items.some((i) => i.kind === "all") && (() => {
                  idx++;
                  return (
                    <Link id={`${uid}-opt-${idx}`} role="option" aria-selected={idx === active} href={`/search?q=${encodeURIComponent(term)}`} onClick={() => saveRecent(term)} className={`mt-1 block rounded px-2 py-2 text-center text-sm font-medium ${idx === active ? "bg-surface-muted" : "hover:bg-surface-muted"}`}>
                      See all results for &ldquo;{term}&rdquo;
                    </Link>
                  );
                })()}
              </>
            )
          )}
        </div>
      )}
    </div>
  );
}
