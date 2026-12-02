"use client";

import { useMemo, useState } from "react";
import { BLOCK_TYPES, getBlockDef } from "@/components/blocks/registry";
import { SIMPLE_GROUPS, SIMPLE_HIDDEN_TYPES, getSimpleMeta, type SimpleGroup } from "@/components/blocks/simple-meta";
import { Ico } from "../icons";
import { MiniPreview } from "./AddGallery";
import { matchesQuery } from "./outline";
import { Overlay } from "./Overlay";

type Item = { type: string; name: string; description: string; group: SimpleGroup };

export const POPULAR_TYPES = ["HeroBanner", "ImageWithText", "ProductGrid", "TestimonialGrid", "Button"] as const;

type Props = {
  disabled?: Record<string, string>;
  /** Receives the block type. Insertion position is decided by the caller (where the user clicked "+"). */
  onPick: (type: string) => void;
  onClose: () => void;
  heading?: string;
  /** Plain-words hint shown under the title, e.g. "It will be added after Big banner." */
  hint?: string;
  /** Opens the drag-and-drop section designer. */
  onDesign?: () => void;
};

function Card({ i, off, onPick, compact }: { i: Item; off?: string; onPick: () => void; compact?: boolean }) {
  return (
    <button
      type="button"
      disabled={!!off}
      title={off}
      onClick={onPick}
      className="group flex h-full w-full flex-col gap-2 rounded-xl border border-border bg-surface p-2 text-left transition-shadow hover:border-accent hover:shadow-md focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50"
    >
      <div aria-hidden="true" className={compact ? "h-16 overflow-hidden rounded-lg border border-border bg-surface-muted/50" : "h-20 overflow-hidden rounded-lg border border-border bg-surface-muted/50"}>
        <MiniPreview type={i.type} />
      </div>
      <span className="px-1 text-sm font-semibold text-text">{i.name}</span>
      {!compact && <span className="px-1 pb-1 text-[13px] text-muted">{i.description}</span>}
    </button>
  );
}

/** "What do you want to add?" gallery: search, a Popular row, then everything by group. */
export function AddSectionGallery({ disabled, onPick, onClose, heading = "Add a section", hint, onDesign }: Props) {
  const [q, setQ] = useState("");
  const items = useMemo(() => {
    const seen = new Set<string>();
    const out: Item[] = [];
    for (const t of BLOCK_TYPES) {
      if (SIMPLE_HIDDEN_TYPES.includes(t) || !getBlockDef(t)) continue;
      const m = getSimpleMeta(t);
      const def = getBlockDef(t)!;
      const name = m?.name ?? def.label;
      if (seen.has(name)) continue;
      seen.add(name);
      out.push({ type: t, name, description: m?.description ?? def.description, group: m?.group ?? "Layout" });
    }
    return out;
  }, []);
  const popular = useMemo(() => POPULAR_TYPES.map((t) => items.find((i) => i.type === t)).filter((i): i is Item => !!i), [items]);
  const searching = q.trim().length > 0;
  const results = useMemo(() => items.filter((i) => matchesQuery(q, i.name, i.description, i.group)), [items, q]);
  const groups = useMemo(() => SIMPLE_GROUPS.map((g) => ({ group: g, items: items.filter((i) => i.group === g) })).filter((g) => g.items.length), [items]);
  const pick = (t: string) => {
    onPick(t);
    onClose();
  };
  return (
    <Overlay title={heading} onClose={onClose} size="max-w-4xl">
      <div className="sticky top-0 z-10 border-b border-border bg-surface p-4">
        {hint && <p className="mb-2 text-sm text-muted">{hint}</p>}
        <label className="relative block">
          <span className="sr-only">Search sections</span>
          <Ico name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            type="search"
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search, for example photo, reviews or button"
            className="h-11 w-full rounded-lg border border-border-strong bg-surface pl-9 pr-3 text-sm text-text placeholder:text-muted focus-visible:outline-2 focus-visible:outline-ring"
          />
        </label>
      </div>
      <div className="space-y-6 p-4">
        {onDesign && !searching && (
          <button
            type="button"
            onClick={() => {
              onDesign();
              onClose();
            }}
            className="flex w-full items-center gap-3 rounded-xl border-2 border-dashed border-accent bg-accent-soft/40 p-4 text-left hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-ring"
          >
            <Ico name="plus" className="h-6 w-6 shrink-0 text-accent" />
            <span>
              <span className="block text-base font-semibold text-text">Design your own section</span>
              <span className="block text-sm text-muted">Drag and drop headings, pictures, buttons and columns to build a section from scratch.</span>
            </span>
          </button>
        )}
        {searching ? (
          results.length ? (
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-label="Search results">
              {results.map((i) => (
                <li key={i.type}>
                  <Card i={i} off={disabled?.[i.type]} onPick={() => pick(i.type)} />
                </li>
              ))}
            </ul>
          ) : (
            <p role="status" className="py-10 text-center text-sm text-muted">
              Nothing matches &quot;{q.trim()}&quot;. Try a simpler word, like &quot;text&quot; or &quot;photo&quot;.
            </p>
          )
        ) : (
          <>
            <section aria-labelledby="g-popular">
              <h3 id="g-popular" className="mb-2 text-sm font-semibold text-text">
                Popular
              </h3>
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                {popular.map((i) => (
                  <li key={i.type}>
                    <Card compact i={i} off={disabled?.[i.type]} onPick={() => pick(i.type)} />
                  </li>
                ))}
              </ul>
            </section>
            {groups.map((g) => (
              <section key={g.group} aria-labelledby={`g-${g.group}`}>
                <h3 id={`g-${g.group}`} className="mb-2 text-sm font-semibold text-text">
                  {g.group}
                </h3>
                <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {g.items.map((i) => (
                    <li key={i.type}>
                      <Card i={i} off={disabled?.[i.type]} onPick={() => pick(i.type)} />
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </>
        )}
      </div>
    </Overlay>
  );
}
