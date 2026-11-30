"use client";

import { memo, useEffect, useRef, useState } from "react";
import type { FieldSpec } from "@/components/blocks/registry";
import { cn } from "@/components/ui";
import { FieldRenderer } from "../fields/FieldRenderer";
import { FieldShell } from "../fields/FieldShell";
import type { FieldProps } from "../fields/env";
import { Ico } from "../icons";
import { indicatorClass, useSortable } from "../sortable";
import { clone, isObj, newId, reorder, type Obj } from "../util";
import { SimpleLinkField } from "./ButtonControl";
import { SimpleImageField } from "./ImageControl";

function blankFor(f: FieldSpec): unknown {
  if (f.default !== undefined) return clone(f.default);
  switch (f.kind) {
    case "number":
    case "range":
      return f.min ?? 0;
    case "boolean":
      return false;
    case "image":
      return { url: "", alt: "" };
    case "link":
      return { label: "", href: "" };
    case "imageList":
    case "items":
    case "list":
      return [];
    case "select":
      return f.options?.[0] ?? "";
    default:
      return "";
  }
}

const icoBtn = "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted hover:bg-surface-muted hover:text-text focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-30";

function Sub({ spec, value, onChange }: { spec: FieldSpec; value: unknown; onChange: (v: unknown) => void }) {
  if (spec.kind === "image") return <SimpleImageField spec={spec} value={value} onChange={onChange} />;
  if (spec.kind === "link") return <SimpleLinkField spec={spec} value={value} onChange={onChange} />;
  return (
    <div className="[&_input]:h-11 [&_input]:text-base [&_textarea]:text-base">
      <FieldRenderer spec={spec} value={value} onChange={onChange} />
    </div>
  );
}

/** Friendly list of cards (reviews, questions, features...): add another, drag or arrow to reorder, collapse, delete with Undo. */
export const SimpleItemsField = memo(function SimpleItemsField({ spec, value, onChange }: FieldProps) {
  const sub = spec.fields ?? [];
  const items: Obj[] = Array.isArray(value) ? (value as unknown[]).map((v) => (isObj(v) ? v : {})) : [];
  const min = spec.minItems ?? 0;
  const max = spec.maxItems ?? 12;
  const keys = useRef<string[]>([]);
  while (keys.current.length < items.length) keys.current.push(newId("r"));
  if (keys.current.length > items.length) keys.current.length = items.length;
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [undo, setUndo] = useState<{ item: Obj; index: number; key: string } | null>(null);
  const [live, setLive] = useState("");

  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), 10000);
    return () => clearTimeout(t);
  }, [undo]);

  const labelField = spec.itemLabelField ?? sub.find((f) => f.kind === "text" || f.kind === "textarea")?.name;
  const noun = spec.label.replace(/s$/i, "").toLowerCase() || "item";
  const title = (it: Obj, i: number) => {
    const v = labelField ? it[labelField] : "";
    const s = typeof v === "string" ? v.trim() : "";
    return s ? (s.length > 44 ? `${s.slice(0, 43)}...` : s) : `New ${noun} ${i + 1}`;
  };

  const move = (from: number, to: number) => {
    if (to < 0 || to >= items.length) return;
    keys.current = reorder(keys.current, from, to);
    onChange(reorder(items, from, to));
    setLive(`Moved to position ${to + 1} of ${items.length}`);
  };
  const sort = useSortable(move);

  const add = () => {
    const k = newId("r");
    keys.current = [...keys.current, k];
    setOpen((o) => ({ ...o, [k]: true }));
    onChange([...items, Object.fromEntries(sub.map((f) => [f.name, blankFor(f)]))]);
  };
  const remove = (i: number) => {
    setUndo({ item: items[i], index: i, key: keys.current[i] });
    keys.current = keys.current.filter((_, j) => j !== i);
    onChange(items.filter((_, j) => j !== i));
    setLive(`Removed ${title(items[i], i)}`);
  };
  const restore = () => {
    if (!undo) return;
    const at = Math.min(undo.index, items.length);
    keys.current = [...keys.current.slice(0, at), undo.key, ...keys.current.slice(at)];
    onChange([...items.slice(0, at), undo.item, ...items.slice(at)]);
    setUndo(null);
    setLive("Restored");
  };
  const setField = (i: number, name: string, v: unknown) => onChange(items.map((it, j) => (j === i ? { ...it, [name]: v } : it)));

  return (
    <FieldShell label={spec.label} help={spec.help} as="fieldset">
      <ol className="space-y-2">
        {items.map((it, i) => {
          const k = keys.current[i];
          const isOpen = open[k] ?? false;
          return (
            <li key={k} {...sort.itemProps(i)} className={cn("relative rounded-xl border border-border bg-surface shadow-sm", indicatorClass(sort.indicator(i)), sort.dragging === i && "opacity-40")}>
              <div className="flex items-center gap-0.5 px-1.5 py-1.5">
                <span {...sort.handleProps(i)} title="Drag to reorder" aria-hidden="true" className="flex h-8 w-6 shrink-0 cursor-grab items-center justify-center text-muted active:cursor-grabbing">
                  <Ico name="grip" />
                </span>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={`${k}-panel`}
                  onClick={() => setOpen((o) => ({ ...o, [k]: !isOpen }))}
                  className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-md px-1.5 text-left text-sm font-medium text-text focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <Ico name="chevron" className={cn("h-3.5 w-3.5 shrink-0 transition-transform motion-reduce:transition-none", isOpen && "rotate-90")} />
                  <span className="truncate">{title(it, i)}</span>
                </button>
                <button type="button" className={icoBtn} aria-label={`Move ${title(it, i)} up`} disabled={i === 0} onClick={() => move(i, i - 1)}>
                  <Ico name="up" className="h-4 w-4" />
                </button>
                <button type="button" className={icoBtn} aria-label={`Move ${title(it, i)} down`} disabled={i === items.length - 1} onClick={() => move(i, i + 1)}>
                  <Ico name="down" className="h-4 w-4" />
                </button>
                <button type="button" className={cn(icoBtn, "hover:text-danger")} aria-label={`Delete ${title(it, i)}`} disabled={items.length <= min} onClick={() => remove(i)}>
                  <Ico name="trash" className="h-4 w-4" />
                </button>
              </div>
              {isOpen && (
                <div id={`${k}-panel`} className="space-y-4 border-t border-border p-3">
                  {sub.map((f) => (
                    <Sub key={f.name} spec={f} value={it[f.name]} onChange={(v) => setField(i, f.name, v)} />
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {!items.length && <p className="rounded-xl border border-dashed border-border-strong px-3 py-4 text-center text-sm text-muted">Nothing here yet. Add your first {noun}.</p>}
      {undo && (
        <div role="status" className="flex items-center justify-between gap-2 rounded-lg bg-neutral-900 px-3 py-2 text-[13px] text-white">
          <span>Removed.</span>
          <button type="button" onClick={restore} className="rounded px-1.5 font-semibold underline focus-visible:outline-2 focus-visible:outline-white">
            Undo
          </button>
        </div>
      )}
      <button
        type="button"
        disabled={items.length >= max}
        onClick={add}
        className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-border-strong text-sm font-medium text-text hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50"
      >
        <Ico name="plus" className="h-4 w-4" />
        Add another {noun}
      </button>
      {items.length >= max && <p className="text-xs text-muted">You have reached the limit of {max}.</p>}
      <span className="sr-only" aria-live="polite">
        {live}
      </span>
    </FieldShell>
  );
});
