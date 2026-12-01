"use client";

import { useCallback, useMemo, useRef, useState, type DragEvent, type KeyboardEvent, type MouseEvent } from "react";
import { findBlock, flattenWithMeta, isContainerType, type Block } from "@/components/blocks/tree";
import { Button } from "@/components/ui";
import { autoScrollY } from "./dnd/autoscroll";
import { classifyRow, spotFor, type DropSpot, type Relation } from "./dnd/geometry";
import { beginDrag, dragStore, payloadFromEvent } from "./dnd/store";
import { Ico } from "./icons";
import { LayerRow, type RowDrop } from "./layers/LayerRow";
import type { LayerFlags } from "./layers/useLayerFlags";
import type { BlockOps } from "./useBlockOps";
import type { Selection } from "./useSelection";

type Props = {
  tree: Block[];
  sel: Selection;
  /** block id -> number of problems (client or server) */
  errors: Map<string, number>;
  flags: LayerFlags;
  ops: BlockOps;
  onAdd: () => void;
  onRename: (id: string, name: string) => void;
};

type DropState = { id: string | null; rel: Relation; ok: boolean; spot: DropSpot } | null;

/** Nested, collapsible layer tree with drag-and-drop re-ordering / re-parenting and keyboard navigation. */
export function LayersPanel({ tree, sel, errors, flags, ops, onAdd, onRename }: Props) {
  const listRef = useRef<HTMLDivElement>(null);
  const [drop, setDrop] = useState<DropState>(null);
  const expandTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [focusId, setFocusId] = useState<string | null>(null);

  const rows = useMemo(() => {
    const all = flattenWithMeta(tree);
    const out: typeof all = [];
    let skipBelow = Infinity;
    for (const e of all) {
      if (e.depth > skipBelow) continue;
      skipBelow = Infinity;
      out.push(e);
      if (flags.collapsed.has(e.block.id) && e.block.children?.length) skipBelow = e.depth;
    }
    return out;
  }, [tree, flags.collapsed]);

  const total = useMemo(() => flattenWithMeta(tree).length, [tree]);
  const tabbable = rows.some((r) => r.block.id === (focusId ?? sel.primary)) ? (focusId ?? sel.primary) : (rows[0]?.block.id ?? null);

  const focusRow = useCallback((id: string) => {
    setFocusId(id);
    requestAnimationFrame(() => listRef.current?.querySelector<HTMLElement>(`[data-layer-id="${CSS.escape(id)}"]`)?.focus());
  }, []);

  const onSelect = useCallback(
    (id: string, e: MouseEvent | KeyboardEvent) => {
      setFocusId(id);
      sel.select(id, { toggle: e.shiftKey || e.metaKey || e.ctrlKey });
    },
    [sel],
  );

  /* ---------- keyboard ---------- */

  const onKey = useCallback(
    (id: string, e: KeyboardEvent<HTMLDivElement>) => {
      if (e.altKey || e.metaKey || e.ctrlKey) return;
      const i = rows.findIndex((r) => r.block.id === id);
      const row = rows[i];
      if (!row) return;
      const go = (j: number) => {
        const t = rows[Math.max(0, Math.min(rows.length - 1, j))];
        if (t) {
          sel.select(t.block.id);
          focusRow(t.block.id);
        }
      };
      const target = e.key === "ArrowDown" ? i + 1 : e.key === "ArrowUp" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? rows.length - 1 : null;
      if (target !== null) {
        e.preventDefault();
        go(target);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        if (row.block.children?.length) {
          if (flags.collapsed.has(id)) flags.expand(id);
          else go(i + 1);
        }
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        if (row.block.children?.length && !flags.collapsed.has(id)) flags.collapse(id);
        else if (row.parentId) {
          sel.select(row.parentId);
          focusRow(row.parentId);
        }
      } else if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        sel.select(id, { toggle: e.shiftKey });
      }
    },
    [rows, sel, flags, focusRow],
  );

  /* ---------- drag and drop ---------- */

  const clearDrop = useCallback(() => {
    clearTimeout(expandTimer.current);
    setDrop(null);
  }, []);

  const resolve = useCallback(
    (id: string, clientY: number, el: HTMLElement, payload: NonNullable<ReturnType<typeof payloadFromEvent>>) => {
      const b = findBlock(tree, id);
      if (!b) return null;
      const r = el.getBoundingClientRect();
      let rel = classifyRow(clientY, r.top, r.height, isContainerType(b.type));
      let spot = spotFor(tree, id, rel);
      let err = spot ? ops.dropError(payload, spot) : "Cannot drop here";
      if (err && rel === "inside") {
        rel = clientY < r.top + r.height / 2 ? "before" : "after";
        spot = spotFor(tree, id, rel);
        err = spot ? ops.dropError(payload, spot) : "Cannot drop here";
      }
      return spot ? { rel, spot, err } : null;
    },
    [tree, ops],
  );

  const onDragOverRow = useCallback(
    (id: string, e: DragEvent<HTMLDivElement>) => {
      const payload = payloadFromEvent(e);
      if (!payload) return;
      const res = resolve(id, e.clientY, e.currentTarget, payload);
      if (!res) return;
      if (!res.err) e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = res.err ? "none" : payload.kind === "move" ? "move" : "copy";
      autoScrollY(listRef.current, e.clientY);
      setDrop((cur) => (cur && cur.id === id && cur.rel === res.rel && cur.ok === !res.err ? cur : { id, rel: res.rel, ok: !res.err, spot: res.spot }));
      // Hovering a collapsed container while dragging opens it.
      clearTimeout(expandTimer.current);
      if (res.rel === "inside" && flags.collapsed.has(id)) expandTimer.current = setTimeout(() => flags.expand(id), 600);
    },
    [resolve, flags],
  );

  const onDropRow = useCallback(
    (id: string, e: DragEvent<HTMLDivElement>) => {
      const payload = payloadFromEvent(e);
      clearDrop();
      if (!payload) return;
      e.preventDefault();
      e.stopPropagation();
      const res = resolve(id, e.clientY, e.currentTarget, payload);
      const files = payload.kind === "files" ? Array.from(e.dataTransfer.files) : undefined;
      dragStore.clear();
      if (res) ops.drop(payload, res.spot, files);
    },
    [resolve, ops, clearDrop],
  );

  // Dropping on the empty area below the rows = end of the page.
  const onListDragOver = (e: DragEvent<HTMLDivElement>) => {
    const payload = payloadFromEvent(e);
    if (!payload) return;
    const spot = { parentId: null, index: tree.length };
    const err = ops.dropError(payload, spot);
    if (!err) e.preventDefault();
    e.dataTransfer.dropEffect = err ? "none" : "copy";
    autoScrollY(listRef.current, e.clientY);
    setDrop((cur) => (cur && cur.id === null && cur.ok === !err ? cur : { id: null, rel: "after", ok: !err, spot }));
  };
  const onListDrop = (e: DragEvent<HTMLDivElement>) => {
    const payload = payloadFromEvent(e);
    clearDrop();
    if (!payload) return;
    e.preventDefault();
    const files = payload.kind === "files" ? Array.from(e.dataTransfer.files) : undefined;
    dragStore.clear();
    ops.drop(payload, { parentId: null, index: tree.length }, files);
  };

  const onDragStart = useCallback(
    (id: string, e: DragEvent<HTMLDivElement>) => {
      const ids = sel.ids.includes(id) ? sel.ids : [id];
      beginDrag(e, { kind: "move", ids }, id);
    },
    [sel.ids],
  );

  const onToggleLocked = flags.toggleLocked;
  const del = useCallback((id: string) => ops.remove([id]), [ops]);
  const dup = useCallback((id: string) => ops.duplicate([id]), [ops]);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="p-3">
        <Button variant="primary" className="w-full" onClick={onAdd}>
          <Ico name="plus" />
          Add block
        </Button>
      </div>
      <h2 className="px-3 pb-1 text-xs font-semibold uppercase tracking-wide text-muted">Layers ({total})</h2>
      <div
        ref={listRef}
        role="tree"
        aria-label="Layers"
        aria-multiselectable="true"
        className="min-h-0 flex-1 space-y-px overflow-y-auto px-2 pb-3"
        onDragOver={onListDragOver}
        onDrop={onListDrop}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) clearDrop();
        }}
      >
        {rows.map((r) => (
          <LayerRow
            key={r.block.id}
            block={r.block}
            depth={r.depth}
            hasChildren={!!r.block.children?.length}
            expanded={!flags.collapsed.has(r.block.id)}
            selected={sel.has(r.block.id)}
            primary={sel.primary === r.block.id}
            focusable={tabbable === r.block.id}
            hidden={flags.hidden.has(r.block.id)}
            locked={flags.locked.has(r.block.id)}
            errors={errors.get(r.block.id) ?? 0}
            drop={drop && drop.id === r.block.id ? { rel: drop.rel, ok: drop.ok } : (null as RowDrop)}
            onSelect={onSelect}
            onToggleExpand={flags.toggleCollapsed}
            onToggleHidden={flags.toggleHidden}
            onToggleLocked={onToggleLocked}
            onDuplicate={dup}
            onDelete={del}
            onRename={onRename}
            onDragStart={onDragStart}
            onDragOverRow={onDragOverRow}
            onDropRow={onDropRow}
            onDragEnd={dragStore.clear}
            onKey={onKey}
          />
        ))}
        {!rows.length && <p className="px-2 py-6 text-center text-sm text-muted">No blocks yet. Add one, or drag a block, template or image here.</p>}
        {drop && drop.id === null && <div aria-hidden="true" className={`mx-1 mt-1 h-0.5 rounded ${drop.ok ? "bg-accent" : "bg-danger"}`} />}
        <div className="h-10" aria-hidden="true" />
      </div>
    </div>
  );
}
