"use client";

import { useCallback, useMemo, useRef, useState, useSyncExternalStore, type DragEvent, type MouseEvent as RMouseEvent } from "react";
import { BlockRenderer, describeBlock, getBlockDef, type RenderCtx } from "@/components/blocks/registry";
import { findBlock, findLocation, isContainerType, type Block } from "@/components/blocks/tree";
import { autoScrollY } from "../dnd/autoscroll";
import type { DropSpot } from "../dnd/geometry";
import { beginDrag, dragStore, payloadFromEvent, type DragPayload } from "../dnd/store";
import type { BlockOps } from "../useBlockOps";
import type { Selection } from "../useSelection";
import { captureStyle, InlineEditor, type InlineSession } from "./InlineEditor";
import { locateDrop } from "./locate";
import { SelectionOverlay, type DropFeedback } from "./SelectionOverlay";
import type { ToolbarActions } from "./FloatingToolbar";
import { useBlockRects } from "./useBlockRects";
import { AddHereTarget, EmptyPage } from "./EmptyPage";

type Props = {
  /** Full tree (hidden blocks included): used for lookups. */
  tree: Block[];
  /** Tree actually rendered (hidden blocks removed). */
  display: Block[];
  ctx: RenderCtx;
  sel: Selection;
  ops: BlockOps;
  errorIds: Set<string>;
  lockedIds: ReadonlySet<string>;
  preview: boolean;
  onAddAt: (spot: DropSpot) => void;
  /** Opens the ready-made designs chooser (empty-page state). */
  onStarter?: () => void;
  onSetProp: (id: string, name: string, value: unknown) => void;
  onSetProps: (id: string, values: Record<string, unknown>, key?: string) => void;
};

const normalize = (s: string) => s.replace(/\s+/g, " ").trim();

function dropLabel(p: DragPayload, err: string | null): string {
  if (err) return err;
  if (p.kind === "new") return `Add ${getBlockDef(p.type)?.label ?? p.type}`;
  if (p.kind === "template") return `Add "${p.name}"`;
  if (p.kind === "move") return p.ids.length > 1 ? `Move ${p.ids.length} blocks` : "Move block";
  return p.count > 1 ? `Add ${p.count} images` : "Add image";
}

/** Everything rendered inside the canvas iframe: the live blocks plus the editing overlay. */
export function CanvasStage({ tree, display, ctx, sel, ops, errorIds, lockedIds, preview, onAddAt, onStarter, onSetProp, onSetProps }: Props) {
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [drop, setDrop] = useState<DropFeedback | null>(null);
  const dropKey = useRef("");
  const [inline, setInline] = useState<InlineSession | null>(null);
  const dragging = useSyncExternalStore(dragStore.subscribe, () => dragStore.get() !== null, () => false);
  const { rects, width } = useBlockRects(root, !preview, display);

  const clearDrop = useCallback(() => {
    dropKey.current = "";
    setDrop(null);
  }, []);

  /* ---------- selection ---------- */

  const blockIdAt = (t: EventTarget | null): string | null => (t as Element | null)?.closest?.("[data-block-id]")?.getAttribute("data-block-id") ?? null;

  const onClickCapture = (e: RMouseEvent) => {
    // The canvas is a editing surface: nothing inside it navigates or submits.
    if ((e.target as Element).closest?.("a,button,form,summary")) e.preventDefault();
    if (preview || inline) return;
    const id = blockIdAt(e.target);
    if (!id) {
      sel.select(null);
      return;
    }
    sel.select(id, { toggle: e.shiftKey || e.metaKey || e.ctrlKey });
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (preview || dragging) return;
    const id = blockIdAt(e.target);
    setHoverId((cur) => (cur === id ? cur : id));
  };

  /* ---------- inline editing ---------- */

  const onDoubleClick = (e: RMouseEvent) => {
    if (preview) return;
    const id = blockIdAt(e.target);
    const block = id ? findBlock(tree, id) : null;
    if (!id || !block || !root) return;
    const def = getBlockDef(block.type);
    const fields = (def?.fields ?? []).filter((f) => f.inline && (f.kind === "text" || f.kind === "textarea"));
    if (!fields.length) return;
    if (lockedIds.has(id)) return;
    const blockEl = (e.target as Element).closest("[data-block-id]") as HTMLElement;
    // Walk up from the clicked node to the element whose text is exactly one of the inline fields.
    let found: { field: (typeof fields)[number]; el: HTMLElement } | null = null;
    for (let el: HTMLElement | null = e.target as HTMLElement; el && el !== blockEl.parentElement && !found; el = el.parentElement) {
      const txt = normalize(el.textContent ?? "");
      if (!txt) continue;
      const f = fields.find((x) => normalize(String(block.props[x.name] ?? "")) === txt);
      if (f) found = { field: f, el };
    }
    if (!found) return;
    window.getSelection?.()?.removeAllRanges();
    const o = root.getBoundingClientRect();
    const r = found.el.getBoundingClientRect();
    sel.select(id);
    setInline({
      blockId: id,
      field: found.field.name,
      value: String(block.props[found.field.name] ?? ""),
      max: found.field.max ?? 500,
      multiline: found.field.kind === "textarea",
      required: !!found.field.required,
      box: { left: r.left - o.left, top: r.top - o.top, width: r.width, height: r.height },
      style: captureStyle(found.el),
      target: found.el,
    });
  };

  /* ---------- drag and drop onto the canvas ---------- */

  const onDragOver = (e: DragEvent) => {
    const payload = payloadFromEvent(e);
    if (!payload || !root || preview) return;
    const doc = root.ownerDocument;
    const loc = locateDrop(doc, root, tree, e.clientX, e.clientY, (s) => !ops.dropError(payload, s));
    if (!loc) return;
    const err = ops.dropError(payload, loc.spot);
    if (!err) e.preventDefault();
    e.dataTransfer.dropEffect = err ? "none" : payload.kind === "move" ? "move" : "copy";
    autoScrollY(doc.scrollingElement, e.clientY, 0, doc.defaultView?.innerHeight ?? 0);
    const o = root.getBoundingClientRect();
    const key = `${loc.spot.parentId}:${loc.spot.index}:${err ?? ""}:${Math.round(e.clientX / 24)}:${Math.round(e.clientY / 24)}`;
    if (key === dropKey.current) return;
    dropKey.current = key;
    setDrop({ indicator: loc.indicator, ok: !err, label: dropLabel(payload, err), x: e.clientX - o.left, y: e.clientY - o.top });
  };

  const onDrop = (e: DragEvent) => {
    const payload = payloadFromEvent(e);
    clearDrop();
    if (!payload || !root || preview) return;
    e.preventDefault();
    const loc = locateDrop(root.ownerDocument, root, tree, e.clientX, e.clientY, (s) => !ops.dropError(payload, s));
    dragStore.clear();
    if (!loc) return;
    const files = payload.kind === "files" ? Array.from(e.dataTransfer.files) : undefined;
    ops.drop(payload, loc.spot, files);
  };

  const onDragLeave = (e: DragEvent) => {
    const next = e.relatedTarget as Node | null;
    if (!next || !e.currentTarget.contains(next)) clearDrop();
  };

  /* ---------- toolbar ---------- */

  const toolbarFor = useCallback(
    (id: string): ToolbarActions => {
      const b = findBlock(tree, id);
      const container = !!b && isContainerType(b.type);
      return {
        onMove: (d) => ops.moveBy(d),
        onParent: ops.selectParent,
        onDuplicate: () => ops.duplicate(),
        onCopy: () => void ops.copy(),
        onDelete: () => ops.remove(),
        onAddInside: container ? () => onAddAt({ parentId: id, index: b?.children?.length ?? 0 }) : undefined,
        onSaveTemplate: () => ops.saveAsTemplate(id),
        onDragStart: (e) => beginDrag(e, { kind: "move", ids: sel.ids.includes(id) ? sel.ids : [id] }, b ? describeBlock(b) : "block"),
        onDragEnd: () => dragStore.clear(),
      };
    },
    [tree, ops, sel.ids, onAddAt],
  );

  const empty = display.length === 0;
  const selectedExisting = useMemo(() => sel.ids.filter((i) => findLocation(tree, i)), [sel.ids, tree]);

  return (
    <div style={{ position: "relative" }} onDragOver={onDragOver} onDrop={onDrop} onDragLeave={onDragLeave}>
      <div
        ref={setRoot}
        data-pe-root=""
        data-pe-dragging={dragging ? "" : undefined}
        style={{ minHeight: "100vh", position: "relative" }}
        onClickCapture={onClickCapture}
        onDoubleClick={onDoubleClick}
        onPointerMove={onPointerMove}
        onPointerLeave={() => setHoverId(null)}
        onSubmitCapture={(e) => e.preventDefault()}
      >
        <BlockRenderer blocks={display} ctx={ctx} editing={!preview} />
        {empty && <EmptyPage editing={!preview} onAdd={() => onAddAt({ parentId: null, index: 0 })} onStarter={onStarter} />}
        {!empty && !preview && !dragging && <AddHereTarget onClick={() => onAddAt({ parentId: null, index: tree.length })} />}
      </div>
      {!preview && root && (
        <SelectionOverlay
          root={root}
          tree={tree}
          rects={rects}
          rootWidth={width}
          selectedIds={selectedExisting}
          primary={sel.primary}
          hoverId={hoverId}
          errorIds={errorIds}
          lockedIds={lockedIds}
          drop={drop}
          dragging={dragging}
          editing
          onAddAt={onAddAt}
          toolbarFor={toolbarFor}
          onProps={onSetProps}
        />
      )}
      {inline && <InlineEditor session={inline} onCommit={onSetProp} onClose={() => setInline(null)} />}
    </div>
  );
}
