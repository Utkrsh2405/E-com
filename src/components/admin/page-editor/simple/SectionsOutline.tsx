"use client";

import { Fragment, memo, useEffect, useMemo, useRef, useState } from "react";
import { Button, cn } from "@/components/ui";
import type { Block } from "@/components/blocks/tree";
import { Icon } from "../canvas/icons";
import { beginDrag, dragStore } from "../dnd/store";
import { Ico } from "../icons";
import type { BlockOps } from "../useBlockOps";
import { spotBetween, spotForAddButton, topLevelOf, type InsertSpot } from "./insert";
import { buildOutline, niceName, outlineText, type OutlineRow } from "./outline";
import { PopMenu } from "./PopMenu";

type Props = {
  blocks: Block[];
  /** The selected block (any depth): its top-level section is highlighted. */
  selectedId: string | null;
  hidden: ReadonlySet<string>;
  errorIds: ReadonlySet<string>;
  ops: Pick<BlockOps, "duplicate" | "remove" | "moveTo">;
  onSelect: (id: string) => void;
  onAdd: (spot: InsertSpot) => void;
  onToggleHidden: (id: string) => void;
  onStarter?: () => void;
};

const rowIcon = (type: string) => ({ HeroBanner: "hero", ImageWithText: "image-text", ProductGrid: "grid", TestimonialGrid: "quote", FAQ: "faq", Button: "button", Heading: "heading", AnnouncementBar: "megaphone", Spacer: "spacer", Divider: "divider", ImageGallery: "gallery", FeatureGrid: "features", Columns: "columns", CustomCode: "code", Image: "image" })[type] ?? "section";

function InsertDot({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <li role="presentation" className="group/dot relative -my-1 flex h-3 items-center justify-center">
      <span aria-hidden="true" className="absolute inset-x-3 top-1/2 h-px bg-accent opacity-0 transition-opacity group-hover/dot:opacity-60 group-focus-within/dot:opacity-60" />
      <button
        type="button"
        aria-label={label}
        title={label}
        onClick={onClick}
        className="relative z-10 flex h-5 w-5 items-center justify-center rounded-full border border-accent bg-surface text-accent opacity-0 shadow-sm transition-opacity hover:bg-accent hover:text-accent-foreground focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-ring group-hover/dot:opacity-100 [@media(hover:none)]:opacity-60"
      >
        <Ico name="plus" className="h-3 w-3" />
      </button>
    </li>
  );
}

const Row = memo(function Row({
  row,
  total,
  selected,
  isHidden,
  hasError,
  expanded,
  inner,
  ops,
  onSelect,
  onToggleHidden,
  onToggleExpand,
  onDropAt,
}: {
  row: OutlineRow;
  total: number;
  selected: boolean;
  isHidden: boolean;
  hasError: boolean;
  expanded: boolean;
  inner: Block[];
  ops: Props["ops"];
  onSelect: (id: string) => void;
  onToggleHidden: (id: string) => void;
  onToggleExpand: (id: string) => void;
  onDropAt: (rowIndex: number, after: boolean) => void;
}) {
  const [over, setOver] = useState<"before" | "after" | null>(null);
  const move = (d: -1 | 1) => ops.moveTo([row.id], { parentId: null, index: d < 0 ? row.index - 1 : row.index + 2 });
  return (
    <li
      data-row-id={row.id}
      onDragOver={(e) => {
        if (dragStore.get()?.kind !== "move") return;
        e.preventDefault();
        const r = e.currentTarget.getBoundingClientRect();
        setOver(e.clientY < r.top + r.height / 2 ? "before" : "after");
      }}
      onDragLeave={() => setOver(null)}
      onDrop={(e) => {
        if (dragStore.get()?.kind !== "move") return;
        e.preventDefault();
        const r = e.currentTarget.getBoundingClientRect();
        const after = e.clientY >= r.top + r.height / 2;
        setOver(null);
        onDropAt(row.index, after);
      }}
      className={cn("relative", over === "before" && "before:absolute before:inset-x-1 before:-top-1 before:h-0.5 before:rounded before:bg-accent", over === "after" && "after:absolute after:inset-x-1 after:-bottom-1 after:h-0.5 after:rounded after:bg-accent")}
    >
      <div
        className={cn(
          "group flex items-center gap-1 rounded-xl border bg-surface p-1.5 transition-colors",
          selected ? "border-accent ring-2 ring-accent/20" : "border-border hover:border-border-strong",
          isHidden && "opacity-60",
        )}
      >
        <span
          draggable
          role="img"
          aria-label="Drag to reorder"
          title="Drag to reorder"
          onDragStart={(e) => beginDrag(e, { kind: "move", ids: [row.id] }, row.name)}
          onDragEnd={() => dragStore.clear()}
          className="flex h-9 w-5 shrink-0 cursor-grab items-center justify-center text-muted opacity-60 hover:opacity-100 active:cursor-grabbing"
        >
          <Ico name="grip" className="h-4 w-4" />
        </span>
        <button
          type="button"
          aria-current={selected ? "true" : undefined}
          onClick={() => onSelect(row.id)}
          className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg py-1 text-left focus-visible:outline-2 focus-visible:outline-ring"
        >
          <span aria-hidden="true" className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg", selected ? "bg-accent text-accent-foreground" : "bg-surface-muted text-muted")}>
            <Icon name={rowIcon(row.type)} className="h-4 w-4" />
          </span>
          <span className="min-w-0">
            <span className="flex items-center gap-1.5 text-sm font-medium leading-5 text-text">
              <span className="truncate">{row.name}</span>
              {isHidden && <span className="shrink-0 rounded bg-surface-muted px-1 text-[10px] font-medium uppercase text-muted">Hidden</span>}
              {hasError && <span className="shrink-0 rounded bg-danger-soft px-1 text-[10px] font-medium text-danger">Needs attention</span>}
            </span>
            {row.preview ? <span className="block truncate text-xs leading-4 text-muted">{row.preview}</span> : <span className="block text-xs leading-4 text-muted/70">No text</span>}
          </span>
        </button>
        {row.nested > 0 && (
          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => onToggleExpand(row.id)}
            className="shrink-0 rounded-full border border-border bg-surface-muted px-2 py-0.5 text-[11px] font-medium text-muted hover:text-text focus-visible:outline-2 focus-visible:outline-ring"
          >
            {row.nested} {row.nested === 1 ? "item" : "items"}
          </button>
        )}
        <button
          type="button"
          aria-pressed={isHidden}
          aria-label={isHidden ? `Show ${row.name} on the page` : `Hide ${row.name} while you edit`}
          title={isHidden ? "Show on the page" : "Hide while editing"}
          onClick={() => onToggleHidden(row.id)}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-surface-muted hover:text-text focus-visible:outline-2 focus-visible:outline-ring"
        >
          <Ico name={isHidden ? "eyeoff" : "eye"} className="h-4 w-4" />
        </button>
        <PopMenu
          label={`Options for ${row.name}`}
          width={220}
          groups={[
            {
              items: [
                { label: "Move up", icon: "up", disabled: row.index === 0, onSelect: () => move(-1) },
                { label: "Move down", icon: "down", disabled: row.index >= total - 1, onSelect: () => move(1) },
                { label: "Duplicate", icon: "copy", onSelect: () => ops.duplicate([row.id]) },
              ],
            },
            { items: [{ label: "Delete", desc: "You can undo this.", icon: "trash", danger: true, onSelect: () => ops.remove([row.id]) }] },
          ]}
          trigger={({ props }) => (
            <button type="button" title="More" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-surface-muted hover:text-text focus-visible:outline-2 focus-visible:outline-ring" {...props}>
              <span aria-hidden="true" className="text-lg leading-none">
                ...
              </span>
            </button>
          )}
        />
      </div>
      {expanded && inner.length > 0 && (
        <ul className="ml-7 mt-1 space-y-1 border-l border-border pl-2" aria-label={`Inside ${row.name}`}>
          {inner.map((c) => (
            <li key={c.id}>
              <button type="button" onClick={() => onSelect(c.id)} className="flex w-full min-w-0 items-baseline gap-2 rounded-md px-2 py-1 text-left text-xs hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-ring">
                <span className="shrink-0 font-medium text-text">{niceName(c.type)}</span>
                <span className="truncate text-muted">{outlineText(c)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
});

/** Left rail for Simple mode: one calm card per top-level section, with add dots, hide, menu and drag. */
export const SectionsOutline = memo(function SectionsOutline({ blocks, selectedId, hidden, errorIds, ops, onSelect, onAdd, onToggleHidden, onStarter }: Props) {
  const rows = useMemo(() => buildOutline(blocks), [blocks]);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const listRef = useRef<HTMLUListElement>(null);
  const topSel = topLevelOf(blocks, selectedId);
  const ids = useMemo(() => blocks.map((b) => b.id), [blocks]);
  const hasErr = (b: Block): boolean => errorIds.has(b.id) || (b.children ?? []).some(hasErr);

  useEffect(() => {
    if (!topSel) return;
    const el = listRef.current?.querySelector<HTMLElement>(`[data-row-id="${CSS.escape(topSel)}"]`);
    el?.scrollIntoView({ block: "nearest", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [topSel]);

  const toggleExpand = (id: string) =>
    setExpanded((s) => {
      const n = new Set(s);
      if (!n.delete(id)) n.add(id);
      return n;
    });
  const dropAt = (rowIndex: number, after: boolean) => {
    const p = dragStore.get();
    dragStore.clear();
    if (p?.kind === "move") ops.moveTo(p.ids, { parentId: null, index: rowIndex + (after ? 1 : 0) });
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-surface">
      <div className="space-y-2 border-b border-border p-3">
        <h2 className="text-sm font-semibold text-text">Sections</h2>
        <Button variant="primary" className="w-full" data-tour="add" onClick={() => onAdd(spotForAddButton(ids, topSel))}>
          <Ico name="plus" className="h-4 w-4" />
          Add section
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {rows.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border-strong px-4 py-8 text-center">
            <p className="text-sm font-medium text-text">Nothing here yet</p>
            <p className="mt-1 text-xs text-muted">Sections are the building blocks of your page.</p>
            {onStarter && (
              <button type="button" onClick={onStarter} className="mt-3 text-xs font-medium text-accent underline focus-visible:outline-2 focus-visible:outline-ring">
                Start from a ready-made design
              </button>
            )}
          </div>
        ) : (
          <ul ref={listRef} className="space-y-1.5" aria-label="Page sections">
            <InsertDot label="Add a section at the top" onClick={() => onAdd(spotBetween(-1, rows.length))} />
            {rows.map((r) => (
              <Fragment key={r.id}>
                <Row
                  row={r}
                  total={rows.length}
                  selected={r.id === topSel}
                  isHidden={hidden.has(r.id)}
                  hasError={hasErr(blocks[r.index])}
                  expanded={expanded.has(r.id)}
                  inner={blocks[r.index].children ?? []}
                  ops={ops}
                  onSelect={onSelect}
                  onToggleHidden={onToggleHidden}
                  onToggleExpand={toggleExpand}
                  onDropAt={dropAt}
                />
                <InsertDot label={`Add a section after ${r.name}`} onClick={() => onAdd(spotBetween(r.index, rows.length))} />
              </Fragment>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
});
