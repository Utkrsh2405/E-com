"use client";

import { useEffect, useRef, useState } from "react";
import { Badge, Input } from "@/components/ui";

export type Entity = { id: string; title: string };

/** Search-as-you-type picker for products / collections (talks to /api/admin/discounts/search). */
export default function EntityPicker({
  kind, selected, onChange, label,
}: { kind: "product" | "collection"; selected: Entity[]; onChange: (next: Entity[]) => void; label: string }) {
  const [q, setQ] = useState("");
  const [items, setItems] = useState<Entity[]>([]);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState(false);
  const seq = useRef(0);

  useEffect(() => {
    if (!open) return;
    const n = ++seq.current;
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/admin/discounts/search?kind=${kind}&q=${encodeURIComponent(q)}`, { cache: "no-store" });
        if (!res.ok) throw new Error();
        const j = (await res.json()) as { items: Entity[] };
        if (n === seq.current) {
          setItems(j.items);
          setError(false);
        }
      } catch {
        if (n === seq.current) setError(true);
      }
    }, 200);
    return () => clearTimeout(t);
  }, [q, open, kind]);

  const ids = new Set(selected.map((s) => s.id));
  const toggle = (e: Entity) => onChange(ids.has(e.id) ? selected.filter((s) => s.id !== e.id) : [...selected, e]);

  return (
    <div>
      <Input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onFocus={() => setOpen(true)}
        placeholder={`Search ${label}…`}
        aria-label={`Search ${label}`}
        autoComplete="off"
      />
      {open && (
        <div className="mt-2 max-h-56 overflow-auto rounded-lg border border-border bg-surface" role="listbox" aria-label={`${label} results`}>
          {error && <p className="p-3 text-sm text-danger">Search failed. Try again.</p>}
          {!error && items.length === 0 && <p className="p-3 text-sm text-muted">No matches.</p>}
          {items.map((e) => (
            <label key={e.id} className="flex cursor-pointer items-center gap-2 px-3 py-2 text-sm hover:bg-surface-muted">
              <input type="checkbox" checked={ids.has(e.id)} onChange={() => toggle(e)} className="accent-[var(--accent)]" />
              <span className="truncate">{e.title}</span>
            </label>
          ))}
          <button type="button" onClick={() => setOpen(false)} className="w-full border-t border-border px-3 py-2 text-left text-xs text-muted hover:bg-surface-muted">
            Close results
          </button>
        </div>
      )}
      <div className="mt-2 flex flex-wrap gap-1.5">
        {selected.map((s) => (
          <Badge key={s.id} tone="info">
            <span className="max-w-48 truncate">{s.title}</span>
            <button type="button" aria-label={`Remove ${s.title}`} onClick={() => toggle(s)} className="ml-1.5 text-current opacity-70 hover:opacity-100">×</button>
          </Badge>
        ))}
        {selected.length === 0 && <span className="text-xs text-muted">Nothing selected yet.</span>}
      </div>
    </div>
  );
}
