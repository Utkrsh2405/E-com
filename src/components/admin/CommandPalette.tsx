"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/components/ui";
import { Icon } from "./icons";
import { NAV_GROUPS } from "./nav";
import { RECENT_KEY, isAdminHref, parseRecent, pushRecent, rank, type RecentItem } from "./CommandPaletteLogic";

type Hit = { type: string; id: string; title: string; subtitle?: string; href: string };
type Entry = { key: string; group: string; title: string; subtitle?: string; href: string; hint?: string; keywords?: string; event?: string };

const ACTIONS: Entry[] = [
  { key: "a:product", group: "Quick actions", title: "Create product", href: "/admin/products/new", keywords: "new add" },
  { key: "a:discount", group: "Quick actions", title: "Create discount", href: "/admin/discounts/new", keywords: "coupon code new add" },
  { key: "a:cache", group: "Quick actions", title: "Clear cache", href: "/admin/tools/cache", keywords: "purge revalidate" },
  { key: "a:keys", group: "Quick actions", title: "Keyboard shortcuts", href: "", hint: "?", event: "admin:show-shortcuts" },
];

/** Routes that may not be in nav.ts yet; deduped against nav by href. */
const EXTRA_PAGES: [string, string, string?][] = [
  ["/admin/customers", "Customers"], ["/admin/discounts", "Discounts"], ["/admin/gift-cards", "Gift cards"], ["/admin/inventory", "Inventory"],
  ["/admin/import", "Import / export"], ["/admin/activity", "Activity log", "audit history"], ["/admin/settings/store", "Store settings", "profile checkout gstin"],
  ["/admin/settings/notifications", "Email notifications", "templates"], ["/admin/settings/api-keys", "API keys", "developer rest"], ["/admin/settings/markets", "Markets", "countries currency"],
  ["/admin/settings/shipping", "Shipping", "rates zones"], ["/admin/settings/taxes", "Taxes", "gst vat"], ["/admin/settings/sitemap", "Sitemap"], ["/admin/settings/llms", "llms.txt"],
  ["/admin/settings/ids", "Product IDs and SKUs"], ["/admin/tools/cache", "Cache tools", "clear purge"], ["/admin/profile", "My profile", "theme dark light"],
];

const PAGES: Entry[] = (() => {
  const seen = new Set<string>();
  const out: Entry[] = [];
  for (const g of NAV_GROUPS) for (const i of g.items) if (!seen.has(i.href)) { seen.add(i.href); out.push({ key: `p:${i.href}`, group: "Pages", title: i.label, subtitle: i.description, href: i.href }); }
  for (const [href, title, kw] of EXTRA_PAGES) if (!seen.has(href)) { seen.add(href); out.push({ key: `p:${href}`, group: "Pages", title, href, keywords: kw }); }
  return out;
})();

export function CommandPalette() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [remote, setRemote] = useState<Hit[]>([]);
  const [recent, setRecent] = useState<RecentItem[]>([]);
  const [cursor, setCursor] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const opener = useRef<HTMLElement | null>(null);

  const close = useCallback(() => {
    setOpen(false);
    opener.current?.focus?.();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        opener.current = document.activeElement as HTMLElement | null;
        setOpen((o) => !o);
      }
    };
    const onOpen = () => { opener.current = document.activeElement as HTMLElement | null; setOpen(true); };
    window.addEventListener("keydown", onKey);
    window.addEventListener("admin:open-palette", onOpen);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("admin:open-palette", onOpen); };
  }, []);

  useEffect(() => {
    if (!open) return;
    // Reset transient state each time the palette opens.
    /* eslint-disable react-hooks/set-state-in-effect */
    setQ("");
    setRemote([]);
    setCursor(0);
    try { setRecent(parseRecent(localStorage.getItem(RECENT_KEY))); } catch { setRecent([]); }
    /* eslint-enable react-hooks/set-state-in-effect */
    requestAnimationFrame(() => input.current?.focus());
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [open]);

  useEffect(() => {
    const term = q.trim();
    if (!open || term.length < 2) { // eslint-disable-next-line react-hooks/set-state-in-effect
      setRemote([]);
      return;
    }
    const ctl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`/api/admin/search?q=${encodeURIComponent(term)}`, { signal: ctl.signal });
        if (!r.ok) return setRemote([]);
        const j = (await r.json()) as { results: Hit[] };
        setRemote(j.results.filter((h) => isAdminHref(h.href)));
      } catch { /* aborted or offline */ }
    }, 180);
    return () => { clearTimeout(t); ctl.abort(); };
  }, [q, open]);

  const entries = useMemo<Entry[]>(() => {
    const term = q.trim();
    if (!term) {
      return [
        ...recent.map((r): Entry => ({ key: `r:${r.href}`, group: "Recent", title: r.title, href: r.href })),
        ...ACTIONS,
        ...PAGES.slice(0, 8),
      ];
    }
    const hits = remote.map((h): Entry => ({ key: `h:${h.type}:${h.id}`, group: h.type[0].toUpperCase() + h.type.slice(1) + "s", title: h.title, subtitle: h.subtitle, href: h.href }));
    return [...rank(term, ACTIONS, 3), ...rank(term, PAGES, 8), ...hits];
  }, [q, remote, recent]);

  const go = useCallback((e: Entry) => {
    if (e.event) {
      setOpen(false);
      window.dispatchEvent(new Event(e.event));
      return;
    }
    if (!isAdminHref(e.href)) return;
    try { localStorage.setItem(RECENT_KEY, JSON.stringify(pushRecent(parseRecent(localStorage.getItem(RECENT_KEY)), { title: e.title, href: e.href }))); } catch { /* storage unavailable */ }
    setOpen(false);
    router.push(e.href);
  }, [router]);

  if (!open) return null;
  const active = Math.min(cursor, Math.max(0, entries.length - 1));
  let lastGroup = "";

  return (
    <div className="fixed inset-0 z-[100] flex items-start justify-center bg-black/50 p-4 pt-[12vh]" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div role="dialog" aria-modal="true" aria-label="Command palette" className="app-scope w-full max-w-xl overflow-hidden rounded-2xl border border-border bg-surface shadow-2xl">
        <input
          ref={input}
          value={q}
          onChange={(e) => { setQ(e.target.value); setCursor(0); }}
          onKeyDown={(e) => {
            if (e.key === "Escape") { e.preventDefault(); close(); }
            else if (e.key === "ArrowDown") { e.preventDefault(); setCursor(Math.min(active + 1, entries.length - 1)); }
            else if (e.key === "ArrowUp") { e.preventDefault(); setCursor(Math.max(active - 1, 0)); }
            else if (e.key === "Enter" && entries[active]) { e.preventDefault(); go(entries[active]); }
          }}
          role="combobox"
          aria-expanded="true"
          aria-controls="palette-list"
          aria-activedescendant={entries[active] ? `pal-${active}` : undefined}
          aria-label="Search pages, products, orders, customers"
          placeholder="Search or jump to..."
          autoComplete="off"
          spellCheck={false}
          className="w-full border-b border-border bg-transparent px-4 py-3.5 text-[15px] text-text outline-none"
        />
        <ul id="palette-list" role="listbox" className="max-h-[50vh] overflow-y-auto p-2">
          {entries.length === 0 && <li className="px-3 py-8 text-center text-sm text-muted">No results for &quot;{q}&quot;</li>}
          {entries.map((e, i) => {
            const header = e.group !== lastGroup ? e.group : null;
            lastGroup = e.group;
            return (
              <li key={e.key} role="presentation">
                {header && <div className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-muted">{header}</div>}
                <div
                  id={`pal-${i}`}
                  role="option"
                  aria-selected={i === active}
                  onMouseMove={() => setCursor(i)}
                  onClick={() => go(e)}
                  className={cn("flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm", i === active ? "bg-accent-soft text-accent-soft-foreground" : "text-text")}
                >
                  <span className="min-w-0"><span className="block truncate font-medium">{e.title}</span>{e.subtitle && <span className="block truncate text-xs text-muted">{e.subtitle}</span>}</span>
                  {e.hint && <kbd className="rounded border border-border bg-surface-muted px-1.5 py-0.5 text-[11px] text-muted">{e.hint}</kbd>}
                </div>
              </li>
            );
          })}
        </ul>
        <div className="flex items-center gap-4 border-t border-border bg-surface-muted px-4 py-2 text-[11px] text-muted">
          <span><kbd>↑↓</kbd> navigate</span><span><kbd>Enter</kbd> open</span><span><kbd>Esc</kbd> close</span>
        </div>
      </div>
    </div>
  );
}

/** Small trigger button for the top bar (optional). */
export function CommandPaletteButton({ className }: { className?: string }) {
  return (
    <button type="button" onClick={() => window.dispatchEvent(new Event("admin:open-palette"))} aria-label="Search the admin" className={cn("flex h-9 min-w-0 items-center gap-2.5 rounded-lg border border-border bg-surface-muted px-3 text-left text-[13px] text-muted transition-colors hover:border-border-strong hover:text-text", className)}>
      <Icon name="search" className="h-4 w-4 shrink-0" />
      <span className="flex-1 truncate">Search pages and actions</span>
      <kbd className="hidden shrink-0 rounded border border-border bg-surface px-1.5 font-sans text-[11px] sm:block">Ctrl K</kbd>
    </button>
  );
}
