"use client";

import { useMemo, useState } from "react";
import { TEMPLATES, TEMPLATE_CATEGORIES, instantiateTemplate, type SectionTemplate } from "@/components/blocks/templates";
import type { Block } from "@/components/blocks/tree";
import { Input, cn } from "@/components/ui";
import { TemplateSchematic } from "./panels/TemplateSchematic";

/** dataTransfer type carrying a template id while dragging a template card onto the canvas. */
export const TEMPLATE_DND_TYPE = "application/x-builder-template";

export type TemplatesPanelProps = {
  /** Receives a fresh copy (new ids) of the template's top-level blocks. */
  onInsert: (blocks: Block[], templateId: string) => void;
  className?: string;
};

function Card({ t, onInsert }: { t: SectionTemplate; onInsert: TemplatesPanelProps["onInsert"] }) {
  // Wireframe built once per card from a throwaway instance (ids differ from what gets inserted).
  const preview = useMemo(() => t.build(), [t]);
  return (
    <li>
      <button
        type="button"
        draggable
        onDragStart={(e) => {
          e.dataTransfer.setData(TEMPLATE_DND_TYPE, t.id);
          e.dataTransfer.setData("text/plain", t.name);
          e.dataTransfer.effectAllowed = "copy";
        }}
        onClick={() => {
          const blocks = instantiateTemplate(t.id);
          if (blocks) onInsert(blocks, t.id);
        }}
        aria-label={`Insert template: ${t.name}. ${t.description}`}
        className="group block w-full cursor-grab space-y-2 rounded-lg border border-border bg-surface p-2 text-left transition-colors hover:border-accent focus-visible:outline-2 focus-visible:outline-ring active:cursor-grabbing"
      >
        <TemplateSchematic blocks={preview} />
        <span className="block px-0.5">
          <span className="block text-[13px] font-medium text-text">{t.name}</span>
          <span className="line-clamp-2 block text-xs text-muted">{t.description}</span>
        </span>
      </button>
    </li>
  );
}

/** Searchable, filterable grid of section templates. Click / Enter inserts; drag onto the canvas (type application/x-builder-template). */
export function TemplatesPanel({ onInsert, className }: TemplatesPanelProps) {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string>("All");
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return TEMPLATES.filter((t) => (cat === "All" || t.category === cat) && (!s || `${t.name} ${t.description} ${t.category}`.toLowerCase().includes(s)));
  }, [q, cat]);
  return (
    <div className={cn("space-y-3", className)}>
      <Input type="search" aria-label="Search templates" placeholder="Search templates" value={q} onChange={(e) => setQ(e.target.value)} className="h-9" />
      <div className="flex flex-wrap gap-1" role="group" aria-label="Template categories">
        {["All", ...TEMPLATE_CATEGORIES].map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={cat === c}
            onClick={() => setCat(c)}
            className={cn("h-7 rounded-full border px-3 text-xs focus-visible:outline-2 focus-visible:outline-ring", cat === c ? "border-accent bg-accent-soft font-medium" : "border-border-strong bg-surface hover:bg-surface-muted")}
          >
            {c}
          </button>
        ))}
      </div>
      <p className="text-xs text-muted" aria-live="polite">
        {list.length} template{list.length === 1 ? "" : "s"}. Click to add, or drag onto the page.
      </p>
      {list.length ? (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2" aria-label="Templates">
          {list.map((t) => (
            <Card key={t.id} t={t} onInsert={onInsert} />
          ))}
        </ul>
      ) : (
        <p className="py-8 text-center text-sm text-muted">No templates match your search.</p>
      )}
    </div>
  );
}
