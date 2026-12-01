"use client";

import { memo, useRef, useState } from "react";
import type { FieldSpec } from "@/components/blocks/registry";
import { Button, cn } from "@/components/ui";
import { Ico } from "../icons";
import { indicatorClass, useSortable } from "../sortable";
import { clone, isObj, newId, reorder, type Obj } from "../util";
import { FieldShell } from "./FieldShell";
import { FieldRenderer } from "./FieldRenderer";
import { IconBtn } from "./ImageFields";
import type { FieldProps } from "./env";

/** Default value for a field when creating a new row. */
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

export const ItemsField = memo(function ItemsField({ spec, value, onChange }: FieldProps) {
  const sub = spec.fields ?? [];
  const items: Obj[] = Array.isArray(value) ? (value as unknown[]).map((v) => (isObj(v) ? v : {})) : [];
  const min = spec.minItems ?? 0;
  const max = spec.maxItems ?? 12;
  // Stable keys per row (parallel to items) so collapse state and focus survive reorders.
  const keys = useRef<string[]>([]);
  while (keys.current.length < items.length) keys.current.push(newId("r"));
  if (keys.current.length > items.length) keys.current.length = items.length;
  const [open, setOpen] = useState<Record<string, boolean>>({});

  const labelField = spec.itemLabelField ?? sub.find((f) => f.kind === "text")?.name;
  const rowTitle = (it: Obj, i: number) => {
    const v = labelField ? it[labelField] : "";
    const s = typeof v === "string" ? v.trim() : "";
    return s ? (s.length > 40 ? `${s.slice(0, 39)}…` : s) : `Item ${i + 1}`;
  };

  const move = (from: number, to: number) => {
    keys.current = reorder(keys.current, from, to);
    onChange(reorder(items, from, to));
  };
  const sort = useSortable(move);

  const add = () => {
    const row = Object.fromEntries(sub.map((f) => [f.name, blankFor(f)]));
    const k = newId("r");
    keys.current = [...keys.current, k];
    setOpen((o) => ({ ...o, [k]: true }));
    onChange([...items, row]);
  };
  const dup = (i: number) => {
    const k = newId("r");
    keys.current = [...keys.current.slice(0, i + 1), k, ...keys.current.slice(i + 1)];
    setOpen((o) => ({ ...o, [k]: true }));
    onChange([...items.slice(0, i + 1), clone(items[i]), ...items.slice(i + 1)]);
  };
  const remove = (i: number) => {
    keys.current = keys.current.filter((_, j) => j !== i);
    onChange(items.filter((_, j) => j !== i));
  };
  const setField = (i: number, name: string, v: unknown) => onChange(items.map((it, j) => (j === i ? { ...it, [name]: v } : it)));

  return (
    <FieldShell label={`${spec.label} (${items.length}/${max})`} help={spec.help} as="fieldset">
      <ol className="space-y-2">
        {items.map((it, i) => {
          const k = keys.current[i];
          const isOpen = open[k] ?? false;
          const panelId = `${k}-panel`;
          return (
            <li
              key={k}
              {...sort.itemProps(i)}
              className={cn("relative rounded-lg border border-border bg-surface-muted/40", indicatorClass(sort.indicator(i)), sort.dragging === i && "opacity-40")}
            >
              <div className="flex items-center gap-0.5 px-1 py-1">
                <span {...sort.handleProps(i)} title="Drag to reorder" aria-hidden="true" className="flex h-7 w-6 shrink-0 cursor-grab items-center justify-center text-muted active:cursor-grabbing">
                  <Ico name="grip" />
                </span>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => setOpen((o) => ({ ...o, [k]: !isOpen }))}
                  className="flex h-8 min-w-0 flex-1 items-center gap-1.5 rounded px-1 text-left text-sm font-medium text-text focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <Ico name="chevron" className={cn("h-3.5 w-3.5 shrink-0 transition-transform", isOpen && "rotate-90")} />
                  <span className="truncate">{rowTitle(it, i)}</span>
                </button>
                <IconBtn label={`Move ${rowTitle(it, i)} up`} icon="up" disabled={i === 0} onClick={() => move(i, i - 1)} />
                <IconBtn label={`Move ${rowTitle(it, i)} down`} icon="down" disabled={i === items.length - 1} onClick={() => move(i, i + 1)} />
                <IconBtn label={`Duplicate ${rowTitle(it, i)}`} icon="copy" disabled={items.length >= max} onClick={() => dup(i)} />
                <IconBtn label={`Remove ${rowTitle(it, i)}`} icon="trash" danger disabled={items.length <= min} onClick={() => remove(i)} />
              </div>
              {isOpen && (
                <div id={panelId} className="space-y-3 border-t border-border p-3">
                  {sub.map((f) => (
                    <FieldRenderer key={f.name} spec={f} value={it[f.name]} onChange={(v) => setField(i, f.name, v)} />
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {!items.length && <p className="text-xs text-muted">No items yet.</p>}
      <Button size="sm" variant="secondary" disabled={items.length >= max} onClick={add}>
        <Ico name="plus" className="h-3.5 w-3.5" />
        Add item
      </Button>
      {min > 0 && items.length <= min && <p className="text-xs text-muted">At least {min} required.</p>}
    </FieldShell>
  );
});
