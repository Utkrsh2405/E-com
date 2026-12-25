/* eslint-disable @next/next/no-img-element -- media hosts are admin-configured */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Button, Input, cn } from "@/components/ui";
import type { MediaItem } from "./types";

type LibItem = { id: string; url: string; altText: string | null; width: number | null; height: number | null };

/** Pick existing images from the media library (GET /api/media/library). Returns MediaItems with ids. */
export function MediaLibraryDialog({ onClose, onSelect, exclude, max }: { onClose: () => void; onSelect: (items: MediaItem[]) => void; exclude: Set<string>; max: number }) {
  const [items, setItems] = useState<LibItem[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");
  const [sel, setSel] = useState<Map<string, LibItem>>(new Map());
  const panel = useRef<HTMLDivElement>(null);

  const load = useCallback(async (reset: boolean, after: string | null, query: string) => {
    setLoading(true);
    setErr("");
    try {
      const sp = new URLSearchParams();
      if (query) sp.set("q", query);
      if (after) sp.set("cursor", after);
      const r = await fetch(`/api/media/library?${sp}`);
      if (!r.ok) throw new Error(r.status === 403 ? "You do not have access to the media library" : "Could not load the library");
      const j = (await r.json()) as { items: LibItem[]; nextCursor: string | null };
      setItems((cur) => (reset ? j.items : [...cur, ...j.items]));
      setCursor(j.nextCursor);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to load");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => void load(true, null, q.trim()), q ? 250 : 0);
    return () => clearTimeout(t);
  }, [q, load]);

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    panel.current?.querySelector<HTMLElement>("input")?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("keydown", onKey); prev?.focus(); };
  }, [onClose]);

  const toggle = (i: LibItem) =>
    setSel((m) => {
      const n = new Map(m);
      if (n.has(i.id)) n.delete(i.id);
      else if (n.size < max) n.set(i.id, i);
      return n;
    });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={panel} role="dialog" aria-modal="true" aria-label="Choose images from library" className="flex max-h-[85vh] w-full max-w-3xl flex-col rounded-xl border border-border bg-surface shadow-2xl">
        <div className="flex items-center gap-3 border-b border-border p-4">
          <Input aria-label="Search library" placeholder="Search by alt text or file name" value={q} onChange={(e) => setQ(e.target.value)} />
          <Button type="button" variant="ghost" onClick={onClose}>Close</Button>
        </div>
        <div className="min-h-0 flex-1 overflow-auto p-4">
          {err && <Alert tone="danger" className="mb-3">{err}</Alert>}
          {!loading && !err && items.length === 0 && <p className="py-10 text-center text-sm text-muted">No images found. Upload some first.</p>}
          <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5">
            {items.map((i) => {
              const used = exclude.has(i.id);
              const on = sel.has(i.id);
              return (
                <li key={i.id}>
                  <button
                    type="button"
                    disabled={used}
                    aria-pressed={on}
                    onClick={() => toggle(i)}
                    className={cn("relative block aspect-square w-full overflow-hidden rounded-lg border bg-surface-muted", on ? "border-accent ring-2 ring-accent" : "border-border", used && "opacity-40")}
                  >
                    <img src={i.url} alt={i.altText ?? ""} loading="lazy" className="h-full w-full object-cover" />
                    {used && <span className="absolute inset-x-0 bottom-0 bg-black/60 py-0.5 text-[10px] text-white">Already added</span>}
                    {on && <span className="absolute right-1 top-1 rounded-full bg-accent px-1.5 text-[10px] text-accent-foreground">{[...sel.keys()].indexOf(i.id) + 1}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
          {cursor && (
            <div className="mt-4 text-center">
              <Button type="button" variant="secondary" loading={loading} onClick={() => void load(false, cursor, q.trim())}>Load more</Button>
            </div>
          )}
        </div>
        <div className="flex items-center justify-between border-t border-border p-4">
          <span className="text-sm text-muted">{sel.size} selected (max {max})</span>
          <Button
            type="button"
            variant="primary"
            disabled={sel.size === 0}
            onClick={() => {
              onSelect([...sel.values()].map((i) => ({ mediaId: i.id, url: i.url, alt: i.altText ?? "", width: i.width })));
              onClose();
            }}
          >
            Add {sel.size || ""} image{sel.size === 1 ? "" : "s"}
          </Button>
        </div>
      </div>
    </div>
  );
}
