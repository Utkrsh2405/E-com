"use client";

import { useId, useRef, useState } from "react";
import { Button, Input, Select, cn } from "@/components/ui";
import type { NavItem } from "@/lib/navigation/schema";
import {
  URL_CHOICE, addMenuChild, addMenuItem, canAddMenuItem, destinationChoice, moveInArray, moveMenuChild, moveMenuItem, normalizeWebAddress,
  removeMenuChild, removeMenuItem, updateMenuChild, updateMenuItem, type Destination,
} from "@/lib/site/header-editor";
import { IconButton, useDesigner } from "./controls";
import { DIcon } from "./icons";

/** "Where does it go?" dropdown. Known pages, collections and pages first; "A web address" reveals a text box. */
export function DestinationSelect({ href, onHref, onPickLabel, error }: { href: string; onHref: (h: string) => void; onPickLabel?: (label: string) => void; error?: string }) {
  const { destinations } = useDesigner();
  const id = useId();
  const choice = destinationChoice(href, destinations);
  const groups = ["Pages", "Collections", "Custom pages"] as const;
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="sr-only">
        Where does it go?
      </label>
      <Select
        id={id}
        value={choice}
        onChange={(e) => {
          const v = e.target.value;
          if (v === URL_CHOICE) return onHref(href && choice === URL_CHOICE ? href : "https://");
          onHref(v);
          const d = destinations.find((x) => x.value === v);
          if (d) onPickLabel?.(d.label);
        }}
      >
        {groups.map((g) => {
          const opts = destinations.filter((d: Destination) => d.group === g);
          return opts.length ? (
            <optgroup key={g} label={g}>
              {opts.map((d) => (
                <option key={d.value} value={d.value}>
                  {d.label}
                </option>
              ))}
            </optgroup>
          ) : null;
        })}
        <option value={URL_CHOICE}>A web address…</option>
      </Select>
      {choice === URL_CHOICE ? (
        <Input
          aria-label="Web address"
          inputMode="url"
          value={href}
          placeholder="https://example.com/page"
          aria-invalid={error ? true : undefined}
          onChange={(e) => onHref(e.target.value)}
          onBlur={() => onHref(normalizeWebAddress(href))}
        />
      ) : null}
      {error ? <p className="text-xs text-danger">{error}</p> : null}
    </div>
  );
}

type RowProps = {
  label: string;
  href: string;
  onLabel: (v: string) => void;
  onHref: (v: string) => void;
  onRemove: () => void;
  onMove: (dir: -1 | 1) => void;
  canUp: boolean;
  canDown: boolean;
  labelError?: string;
  hrefError?: string;
  nested?: boolean;
  /** Drag & drop plumbing (HTML5). */
  dnd: { onStart: () => void; onOver: () => void; onDrop: () => void; dragging: boolean; over: boolean };
  children?: React.ReactNode;
};

function LinkRow({ label, href, onLabel, onHref, onRemove, onMove, canUp, canDown, labelError, hrefError, nested, dnd, children }: RowProps) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <li
      onDragOver={(e) => {
        e.preventDefault();
        dnd.onOver();
      }}
      onDrop={(e) => {
        e.preventDefault();
        dnd.onDrop();
      }}
      className={cn("group rounded-lg border bg-surface transition-colors", dnd.over ? "border-accent" : "border-border", dnd.dragging && "opacity-50", nested && "ml-6")}
    >
      <div className="flex items-center gap-1.5 p-1.5">
        <span
          draggable
          onDragStart={(e) => {
            e.dataTransfer.effectAllowed = "move";
            e.dataTransfer.setData("text/plain", "");
            dnd.onStart();
          }}
          aria-hidden
          title="Drag to reorder"
          className="inline-flex h-8 w-6 cursor-grab touch-none items-center justify-center text-muted active:cursor-grabbing"
        >
          <DIcon name="grip" className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <label htmlFor={id} className="sr-only">
            Link name
          </label>
          <Input id={id} value={label} maxLength={80} placeholder="Link name" aria-invalid={labelError ? true : undefined} onChange={(e) => onLabel(e.target.value)} className="h-8" />
        </div>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="max-w-[7rem] shrink-0 truncate rounded-md px-2 py-1 text-xs font-medium text-muted hover:bg-surface-muted hover:text-text focus-visible:outline-2 focus-visible:outline-ring"
        >
          {open ? "Done" : hrefError ? "Fix link" : "Edit link"}
        </button>
        <div className="flex shrink-0 items-center opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100 max-lg:opacity-100">
          <IconButton label="Move up" onClick={() => onMove(-1)} disabled={!canUp}>
            <DIcon name="up" />
          </IconButton>
          <IconButton label="Move down" onClick={() => onMove(1)} disabled={!canDown}>
            <DIcon name="down" />
          </IconButton>
          <IconButton label="Remove link" onClick={onRemove} className="hover:text-danger">
            <DIcon name="trash" />
          </IconButton>
        </div>
      </div>
      {labelError ? <p className="px-3 pb-2 text-xs text-danger">{labelError}</p> : null}
      {open || hrefError ? (
        <div className="border-t border-border p-2.5">
          <p className="mb-1.5 text-xs font-medium text-muted">Where does it go?</p>
          <DestinationSelect href={href} onHref={onHref} onPickLabel={(l) => !label.trim() && onLabel(l)} error={hrefError} />
        </div>
      ) : null}
      {children}
    </li>
  );
}

function AddLink({ onAdd, disabled, note }: { onAdd: (l: { label: string; href: string }) => void; disabled?: boolean; note?: string }) {
  const { destinations } = useDesigner();
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState("");
  const [href, setHref] = useState("/products");
  if (!open)
    return (
      <div className="space-y-1">
        <Button variant="secondary" size="sm" disabled={disabled} onClick={() => { setOpen(true); setTimeout(() => document.getElementById("add-link-label")?.focus(), 0); }}>
          <DIcon name="plus" className="h-4 w-4" /> Add a link
        </Button>
        {disabled && note ? <p className="text-xs text-muted">{note}</p> : null}
      </div>
    );
  const submit = () => {
    const name = label.trim() || destinations.find((d) => d.value === href)?.label || "";
    if (!name) return document.getElementById("add-link-label")?.focus();
    onAdd({ label: name, href: normalizeWebAddress(href) || "/" });
    setLabel("");
    setHref("/products");
    setOpen(false);
  };
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
      className="space-y-2 rounded-lg border border-accent/50 bg-surface-muted p-3"
    >
      <div className="space-y-1.5">
        <label htmlFor="add-link-label" className="text-sm font-medium">
          Link name
        </label>
        <Input id="add-link-label" value={label} maxLength={80} placeholder="e.g. Shop all" onChange={(e) => setLabel(e.target.value)} />
      </div>
      <div className="space-y-1.5">
        <p className="text-sm font-medium">Where does it go?</p>
        <DestinationSelect href={href} onHref={setHref} onPickLabel={(l) => !label.trim() && setLabel(l)} />
      </div>
      <div className="flex gap-2">
        <Button type="submit" size="sm">
          Add link
        </Button>
        <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

/** Friendly menu list: rename inline, drag to reorder, one-click dropdowns. Works on a flat list of { label, href } too. */
export function MenuEditor({ items, onChange, issuePrefix, allowDropdowns = true, emptyText = "No links yet." }: { items: NavItem[]; onChange: (next: NavItem[], step?: boolean) => void; issuePrefix: string; allowDropdowns?: boolean; emptyText?: string }) {
  const { issues } = useDesigner();
  const drag = useRef<{ kind: "top" | "child"; parent: number; index: number } | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const done = () => {
    drag.current = null;
    setOver(null);
    setDragging(null);
  };
  const canAdd = canAddMenuItem(items);

  return (
    <div className="space-y-3">
      {items.length === 0 ? <p className="rounded-lg border border-dashed border-border px-3 py-4 text-center text-sm text-muted">{emptyText}</p> : null}
      <ul className="space-y-2" onDragEnd={done}>
        {items.map((it, i) => {
          const key = `t${i}`;
          return (
            <LinkRow
              key={`${i}`}
              label={it.label}
              href={it.href}
              onLabel={(v) => onChange(updateMenuItem(items, i, { label: v }))}
              onHref={(v) => onChange(updateMenuItem(items, i, { href: v }))}
              onRemove={() => onChange(removeMenuItem(items, i), true)}
              onMove={(d) => onChange(moveMenuItem(items, i, i + d), true)}
              canUp={i > 0}
              canDown={i < items.length - 1}
              labelError={issues[`${issuePrefix}.${i}.label`]}
              hrefError={issues[`${issuePrefix}.${i}.href`]}
              dnd={{
                dragging: dragging === key,
                over: over === key && dragging !== key,
                onStart: () => {
                  drag.current = { kind: "top", parent: -1, index: i };
                  setDragging(key);
                },
                onOver: () => drag.current?.kind === "top" && setOver(key),
                onDrop: () => {
                  const d = drag.current;
                  if (d?.kind === "top") onChange(moveMenuItem(items, d.index, i), true);
                  done();
                },
              }}
            >
              {allowDropdowns ? (
                <div className="border-t border-border/60 px-2 py-1.5">
                  {it.children?.length ? (
                    <ul className="mb-1.5 space-y-2 pt-1.5">
                      {it.children.map((c, ci) => {
                        const ck = `c${i}.${ci}`;
                        return (
                          <LinkRow
                            key={ci}
                            nested
                            label={c.label}
                            href={c.href}
                            onLabel={(v) => onChange(updateMenuChild(items, i, ci, { label: v }))}
                            onHref={(v) => onChange(updateMenuChild(items, i, ci, { href: v }))}
                            onRemove={() => onChange(removeMenuChild(items, i, ci), true)}
                            onMove={(d) => onChange(moveMenuChild(items, i, ci, ci + d), true)}
                            canUp={ci > 0}
                            canDown={ci < (it.children?.length ?? 0) - 1}
                            labelError={issues[`${issuePrefix}.${i}.children.${ci}.label`]}
                            hrefError={issues[`${issuePrefix}.${i}.children.${ci}.href`]}
                            dnd={{
                              dragging: dragging === ck,
                              over: over === ck && dragging !== ck,
                              onStart: () => {
                                drag.current = { kind: "child", parent: i, index: ci };
                                setDragging(ck);
                              },
                              onOver: () => drag.current?.kind === "child" && drag.current.parent === i && setOver(ck),
                              onDrop: () => {
                                const d = drag.current;
                                if (d?.kind === "child" && d.parent === i) onChange(moveMenuChild(items, i, d.index, ci), true);
                                done();
                              },
                            }}
                          />
                        );
                      })}
                    </ul>
                  ) : null}
                  <button
                    type="button"
                    disabled={!canAdd}
                    onClick={() => onChange(addMenuChild(items, i), true)}
                    className="rounded px-1 py-0.5 text-xs font-medium text-accent hover:underline focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50"
                  >
                    {it.children?.length ? "+ Add to dropdown" : "+ Add dropdown"}
                  </button>
                </div>
              ) : null}
            </LinkRow>
          );
        })}
      </ul>
      <AddLink disabled={!canAdd} note="You have reached the limit for this menu." onAdd={(l) => onChange(addMenuItem(items, l), true)} />
    </div>
  );
}

/** Flat list of links ({label, href}) for footer "Links" columns and legal links. */
export function LinkList({ links, onChange, issuePrefix, max }: { links: { label: string; href: string }[]; onChange: (next: { label: string; href: string }[], step?: boolean) => void; issuePrefix: string; max: number }) {
  const { issues } = useDesigner();
  const drag = useRef<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const done = () => {
    drag.current = null;
    setOver(null);
  };
  return (
    <div className="space-y-3">
      {links.length === 0 ? <p className="rounded-lg border border-dashed border-border px-3 py-4 text-center text-sm text-muted">No links yet.</p> : null}
      <ul className="space-y-2" onDragEnd={done}>
        {/* eslint-disable-next-line react-hooks/refs -- handlers only touch refs on events */}
        {links.map((l, i) => (
          <LinkRow
            key={i}
            label={l.label}
            href={l.href}
            onLabel={(v) => onChange(links.map((x, xi) => (xi === i ? { ...x, label: v } : x)))}
            onHref={(v) => onChange(links.map((x, xi) => (xi === i ? { ...x, href: v } : x)))}
            onRemove={() => onChange(links.filter((_, xi) => xi !== i), true)}
            onMove={(d) => onChange(moveInArray(links, i, i + d), true)}
            canUp={i > 0}
            canDown={i < links.length - 1}
            labelError={issues[`${issuePrefix}.${i}.label`]}
            hrefError={issues[`${issuePrefix}.${i}.href`]}
            dnd={{
              dragging: false,
              over: over === i && drag.current !== i,
              onStart: () => (drag.current = i),
              onOver: () => setOver(i),
              onDrop: () => {
                if (drag.current !== null) onChange(moveInArray(links, drag.current, i), true);
                done();
              },
            }}
          />
        ))}
      </ul>
      <AddLink disabled={links.length >= max} note={`You can add up to ${max} links here.`} onAdd={(l) => onChange([...links, l], true)} />
    </div>
  );
}
