"use client";

import { memo, useEffect, useRef, useState, type DragEvent, type KeyboardEvent, type MouseEvent } from "react";
import { describeBlock, getBlockDef } from "@/components/blocks/registry";
import type { Block } from "@/components/blocks/tree";
import { cn } from "@/components/ui";
import { Icon } from "../canvas/icons";
import type { Relation } from "../dnd/geometry";

export type RowDrop = { rel: Relation; ok: boolean } | null;

type Props = {
  block: Block;
  depth: number;
  hasChildren: boolean;
  expanded: boolean;
  selected: boolean;
  primary: boolean;
  focusable: boolean;
  hidden: boolean;
  locked: boolean;
  errors: number;
  drop: RowDrop;
  onSelect: (id: string, e: MouseEvent | KeyboardEvent) => void;
  onToggleExpand: (id: string) => void;
  onToggleHidden: (id: string) => void;
  onToggleLocked: (id: string) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
  onRename: (id: string, name: string) => void;
  onDragStart: (id: string, e: DragEvent<HTMLDivElement>) => void;
  onDragOverRow: (id: string, e: DragEvent<HTMLDivElement>) => void;
  onDropRow: (id: string, e: DragEvent<HTMLDivElement>) => void;
  onDragEnd: () => void;
  onKey: (id: string, e: KeyboardEvent<HTMLDivElement>) => void;
};

const MiniBtn = ({ label, on, onClick, children }: { label: string; on?: boolean; onClick: () => void; children: React.ReactNode }) => (
  <button
    type="button"
    aria-label={label}
    aria-pressed={on}
    title={label}
    onClick={(e) => {
      e.stopPropagation();
      onClick();
    }}
    onDoubleClick={(e) => e.stopPropagation()}
    className={cn("inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-muted hover:bg-border/60 hover:text-text focus-visible:outline-2 focus-visible:outline-ring", on && "text-accent")}
  >
    {children}
  </button>
);

export const LayerRow = memo(function LayerRow(p: Props) {
  const { block, depth } = p;
  const def = getBlockDef(block.type);
  const name = describeBlock(block);
  const renamable = block.type === "Section";
  const [editing, setEditing] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (editing) inputRef.current?.select();
  }, [editing]);

  const finishRename = (commit: boolean) => {
    const v = inputRef.current?.value.trim().slice(0, 60) ?? "";
    setEditing(false);
    if (commit && v !== name) p.onRename(block.id, v);
  };

  return (
    <div
      role="treeitem"
      aria-level={depth}
      aria-selected={p.selected}
      aria-expanded={p.hasChildren ? p.expanded : undefined}
      aria-label={`${name}${p.locked ? ", locked" : ""}${p.hidden ? ", hidden" : ""}${p.errors ? `, ${p.errors} problems` : ""}`}
      tabIndex={p.focusable ? 0 : -1}
      data-layer-id={block.id}
      draggable={!p.locked && !editing}
      onDragStart={(e) => p.onDragStart(block.id, e)}
      onDragEnd={p.onDragEnd}
      onDragOver={(e) => p.onDragOverRow(block.id, e)}
      onDrop={(e) => p.onDropRow(block.id, e)}
      onClick={(e) => p.onSelect(block.id, e)}
      onDoubleClick={() => renamable && setEditing(true)}
      onKeyDown={(e) => {
        if (editing) return;
        if (e.key === "F2" && renamable) {
          e.preventDefault();
          setEditing(true);
          return;
        }
        p.onKey(block.id, e);
      }}
      className={cn(
        "group relative flex h-8 cursor-pointer select-none items-center rounded-md pr-1 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring",
        p.primary ? "bg-accent-soft text-accent-soft-foreground" : p.selected ? "bg-accent-soft/60 text-text" : "text-text hover:bg-surface-muted",
        p.hidden && "opacity-50",
        p.drop?.rel === "inside" && (p.drop.ok ? "ring-2 ring-accent bg-accent-soft/50" : "ring-2 ring-danger/70"),
      )}
      style={{ paddingLeft: 2 }}
    >
      {/* indent guides */}
      {Array.from({ length: depth - 1 }, (_, i) => (
        <span key={i} aria-hidden="true" className="h-8 w-3.5 shrink-0 border-l border-border/70" />
      ))}
      {p.hasChildren ? (
        <button
          type="button"
          aria-label={p.expanded ? "Collapse" : "Expand"}
          tabIndex={-1}
          onClick={(e) => {
            e.stopPropagation();
            p.onToggleExpand(block.id);
          }}
          onDoubleClick={(e) => e.stopPropagation()}
          className="inline-flex h-6 w-5 shrink-0 items-center justify-center rounded text-muted hover:text-text"
        >
          <Icon name="chevron" className={cn("h-3.5 w-3.5 transition-transform", p.expanded && "rotate-90")} />
        </button>
      ) : (
        <span className="w-5 shrink-0" aria-hidden="true" />
      )}
      <span className="mr-1.5 inline-flex h-5 w-5 shrink-0 items-center justify-center text-muted">
        <Icon name={def?.icon ?? "box"} className="h-4 w-4" />
      </span>
      {editing ? (
        <input
          ref={inputRef}
          defaultValue={block.type === "Section" ? String(block.props.label ?? "") : name}
          maxLength={60}
          aria-label="Layer name"
          placeholder="Section"
          className="min-w-0 flex-1 rounded border border-accent bg-surface px-1 text-sm text-text outline-none"
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Enter") finishRename(true);
            else if (e.key === "Escape") finishRename(false);
          }}
          onBlur={() => finishRename(true)}
          autoFocus
        />
      ) : (
        <span className="min-w-0 flex-1 truncate" title={renamable ? `${name} (double-click to rename)` : name}>
          {name}
        </span>
      )}
      {p.errors > 0 && (
        <span className="mr-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-semibold text-danger-foreground" title={`${p.errors} problem(s)`}>
          {p.errors}
        </span>
      )}
      <span className={cn("flex items-center", p.hidden || p.locked ? "" : "opacity-0 group-focus-within:opacity-100 group-hover:opacity-100")}>
        <MiniBtn label={p.hidden ? "Show in preview" : "Hide in preview"} on={p.hidden} onClick={() => p.onToggleHidden(block.id)}>
          <Icon name={p.hidden ? "eyeoff" : "eye"} className="h-3.5 w-3.5" />
        </MiniBtn>
        <MiniBtn label={p.locked ? "Unlock" : "Lock"} on={p.locked} onClick={() => p.onToggleLocked(block.id)}>
          <Icon name={p.locked ? "lock" : "unlock"} className="h-3.5 w-3.5" />
        </MiniBtn>
        <span className="hidden items-center group-focus-within:flex group-hover:flex">
          <MiniBtn label="Duplicate" onClick={() => p.onDuplicate(block.id)}>
            <Icon name="copy" className="h-3.5 w-3.5" />
          </MiniBtn>
          <MiniBtn label="Delete" onClick={() => p.onDelete(block.id)}>
            <Icon name="trash" className="h-3.5 w-3.5" />
          </MiniBtn>
        </span>
      </span>
      {/* drop line (between siblings) */}
      {p.drop && p.drop.rel !== "inside" && (
        <span
          aria-hidden="true"
          className={cn("pointer-events-none absolute right-0 h-0.5 rounded", p.drop.ok ? "bg-accent" : "bg-danger")}
          style={{ left: (depth - 1) * 14 + 4, [p.drop.rel === "before" ? "top" : "bottom"]: -1 }}
        />
      )}
    </div>
  );
});
