"use client";

import { useMemo, useState } from "react";
import { getBlockDefsByCategory, getBlockDef } from "@/components/blocks/registry";
import { TEMPLATES, TEMPLATE_CATEGORIES } from "@/components/blocks/templates";
import type { Block } from "@/components/blocks/tree";
import { Input, cn } from "@/components/ui";
import { Icon } from "../canvas/icons";
import { beginDrag, dragStore } from "../dnd/store";
import { deleteSaved, loadRecent, notifySavedChanged, useSavedSections } from "./saved";

export type PickerTab = "blocks" | "templates" | "saved";

type Props = {
  /** Block type -> reason it cannot be added right now. */
  disabled?: Record<string, string>;
  canEditCode: boolean;
  /** Items can be dragged onto the canvas / layers (panel mode). */
  draggable: boolean;
  onPickType: (type: string) => void;
  onPickTemplate: (blocks: Block[], name: string) => void;
  initialTab?: PickerTab;
  /** Compact single-column layout for the sidebar. */
  compact?: boolean;
  /** Opens the drag-and-drop section designer. */
  onDesign?: () => void;
};

const TABS: { id: PickerTab; label: string }[] = [
  { id: "blocks", label: "Blocks" },
  { id: "templates", label: "Templates" },
  { id: "saved", label: "Saved" },
];

function Tile({ icon, title, sub, disabled, why, draggable, onClick, onDragStart }: { icon: string; title: string; sub: string; disabled?: boolean; why?: string | null; draggable: boolean; onClick: () => void; onDragStart: (e: React.DragEvent<HTMLButtonElement>) => void }) {
  return (
    <button
      type="button"
      disabled={disabled}
      title={why ?? (draggable ? `${title}: click to add, or drag it onto the page` : undefined)}
      draggable={draggable && !disabled}
      onDragStart={onDragStart}
      onDragEnd={dragStore.clear}
      onClick={onClick}
      className="flex h-full w-full cursor-grab items-start gap-3 rounded-lg border border-border p-2.5 text-left hover:border-accent hover:bg-accent-soft/40 active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:border-border disabled:hover:bg-transparent"
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-surface-muted text-accent">
        <Icon name={icon} className="h-5 w-5" />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-medium">{title}</span>
        <span className="block text-xs text-muted">{why ?? sub}</span>
      </span>
    </button>
  );
}

const Chips = ({ items, value, onChange, label }: { items: string[]; value: string; onChange: (v: string) => void; label: string }) => (
  <div className="flex flex-wrap gap-1.5" role="group" aria-label={label}>
    {items.map((c) => (
      <button
        key={c}
        type="button"
        aria-pressed={value === c}
        onClick={() => onChange(c)}
        className={cn("rounded-full border px-2.5 py-0.5 text-xs", value === c ? "border-accent bg-accent-soft text-accent-soft-foreground" : "border-border text-muted hover:text-text")}
      >
        {c}
      </button>
    ))}
  </div>
);

/** Tabs (Blocks | Templates | Saved) shared by the sidebar "Add" panel and the insert-here dialog. */
export function PickerBody({ disabled, canEditCode, draggable, onPickType, onPickTemplate, initialTab = "blocks", compact, onDesign }: Props) {
  const [tab, setTab] = useState<PickerTab>(initialTab);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("All");
  const [tcat, setTcat] = useState("All");
  const groups = useMemo(() => getBlockDefsByCategory(), []);
  const saved = useSavedSections(canEditCode);
  const [recent] = useState(loadRecent);
  const needle = q.trim().toLowerCase();
  const grid = compact ? "grid gap-2" : "grid gap-2 sm:grid-cols-2";

  const blockTile = (type: string) => {
    const b = getBlockDef(type);
    if (!b) return null;
    const why = disabled && Object.hasOwn(disabled, type) ? disabled[type] : null;
    return (
      <li key={type}>
        <Tile icon={b.icon} title={b.label} sub={b.description} disabled={!!why} why={why} draggable={draggable} onClick={() => onPickType(type)} onDragStart={(e) => beginDrag(e, { kind: "new", type }, b.label)} />
      </li>
    );
  };

  const shown = groups
    .filter((g) => cat === "All" || g.category === cat)
    .map((g) => ({ ...g, blocks: g.blocks.filter((b) => !needle || `${b.label} ${b.description} ${b.category}`.toLowerCase().includes(needle)) }))
    .filter((g) => g.blocks.length);
  const tpls = TEMPLATES.filter((t) => (tcat === "All" || t.category === tcat) && (!needle || `${t.name} ${t.description} ${t.category}`.toLowerCase().includes(needle)));
  const savedShown = saved.list.filter((s) => !needle || s.name.toLowerCase().includes(needle));

  return (
    <div className="flex h-full min-h-0 flex-col">
      {onDesign && (
        <div className="border-b border-border p-3">
          <button
            type="button"
            onClick={onDesign}
            className="flex w-full items-center gap-2 rounded-lg border-2 border-dashed border-accent bg-accent-soft/40 px-3 py-2 text-left text-sm font-semibold text-text hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-ring"
          >
            <Icon name="plus" className="h-4 w-4 shrink-0 text-accent" />
            Design your own section
          </button>
        </div>
      )}
      <div role="tablist" aria-label="Add" className="flex border-b border-border">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={cn("-mb-px flex-1 border-b-2 px-3 py-2 text-sm font-medium", tab === t.id ? "border-accent text-text" : "border-transparent text-muted hover:text-text")}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="space-y-2.5 border-b border-border p-3">
        <Input type="search" aria-label="Search" placeholder={tab === "blocks" ? "Search blocks..." : tab === "templates" ? "Search templates..." : "Search saved..."} value={q} onChange={(e) => setQ(e.target.value)} />
        {tab === "blocks" && <Chips label="Category" items={["All", ...groups.map((g) => g.category)]} value={cat} onChange={setCat} />}
        {tab === "templates" && <Chips label="Template category" items={["All", ...TEMPLATE_CATEGORIES]} value={tcat} onChange={setTcat} />}
        {draggable && <p className="text-xs text-muted">Click to add, or drag onto the page or the layers.</p>}
      </div>
      <div role="tabpanel" className="min-h-0 flex-1 space-y-5 overflow-y-auto p-3">
        {tab === "blocks" && (
          <>
            {!needle && cat === "All" && recent.length > 0 && (
              <section aria-label="Recent">
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Recent</h3>
                <ul className={grid}>{recent.map(blockTile)}</ul>
              </section>
            )}
            {shown.map((g) => (
              <section key={g.category} aria-label={g.category}>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">{g.category}</h3>
                <ul className={grid}>{g.blocks.map((b) => blockTile(b.type))}</ul>
              </section>
            ))}
            {!shown.length && <p className="py-10 text-center text-sm text-muted">No blocks match your search.</p>}
          </>
        )}
        {tab === "templates" && (
          <>
            <ul className={grid}>
              {tpls.map((t) => (
                <li key={t.id}>
                  <Tile
                    icon="template"
                    title={t.name}
                    sub={t.description}
                    draggable={draggable}
                    onClick={() => onPickTemplate(t.build(), t.name)}
                    onDragStart={(e) => beginDrag(e, { kind: "template", name: t.name, blocks: t.build() }, t.name)}
                  />
                </li>
              ))}
            </ul>
            {!tpls.length && <p className="py-10 text-center text-sm text-muted">No templates match.</p>}
          </>
        )}
        {tab === "saved" && (
          <>
            <ul className={grid}>
              {savedShown.map((s) => (
                <li key={s.id} className="relative">
                  <Tile
                    icon="bookmark"
                    title={s.name}
                    sub={`${s.blocks.length} block${s.blocks.length === 1 ? "" : "s"}`}
                    draggable={draggable}
                    onClick={() => onPickTemplate(s.blocks, s.name)}
                    onDragStart={(e) => beginDrag(e, { kind: "template", name: s.name, blocks: s.blocks }, s.name)}
                  />
                  <button
                    type="button"
                    aria-label={`Delete saved section ${s.name}`}
                    title="Delete"
                    onClick={() => {
                      if (!window.confirm(`Delete saved section "${s.name}"?`)) return;
                      deleteSaved(s.id);
                      notifySavedChanged();
                    }}
                    className="absolute right-1.5 top-1.5 rounded p-1 text-muted hover:bg-danger/10 hover:text-danger"
                  >
                    <Icon name="trash" className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
            {!savedShown.length && (
              <p className="py-10 text-center text-sm text-muted">
                Nothing saved yet. Select a section on the page and choose &quot;Save as template&quot; in its toolbar. Saved sections stay in this browser.
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
