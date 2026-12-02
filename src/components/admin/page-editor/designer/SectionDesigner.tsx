"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BlockRenderer } from "@/components/blocks/registry";
import { describeBlock, newBlock } from "@/components/blocks/registry";
import { findBlock, isContainerType, type Block, type TreeResult } from "@/components/blocks/tree";
import { Button, cn } from "@/components/ui";
import { Icon } from "../canvas/icons";
import { sanitizeBlocks } from "../clipboard";
import { Inspector } from "../Inspector";
import { notifySavedChanged, saveSection } from "../picker/saved";
import { BlocksPreview } from "../simple/BlocksPreview";
import { Overlay } from "../simple/Overlay";
import { useHistory } from "../useHistory";
import {
  PALETTE,
  addElement,
  deleteElement,
  duplicateElement,
  elementCount,
  finishDesign,
  indentElement,
  makeRoot,
  moveElement,
  nudge,
  outdentElement,
  resolveDrop,
  rootId,
  setProp,
  setStyleProp,
  type DropPosition,
  type PaletteItem,
} from "./model";

type Props = {
  canEditCode: boolean;
  /** Returns true when the blocks were added; the designer stays open otherwise. */
  onInsert: (blocks: Block[], name: string) => boolean;
  onClose: () => void;
};

/** What is being dragged: a palette item or an element already in the design. */
type Drag = { kind: "new"; item: PaletteItem } | { kind: "move"; id: string };
type Over = { id: string; pos: DropPosition } | null;

const NO_PRODUCTS = { products: {} };
const MIME = "application/x-section-designer";

function build(item: PaletteItem): Block | null {
  const b = newBlock(item.type);
  if (!b) return null;
  return item.presets ? { ...b, props: { ...b.props, ...item.presets } } : b;
}

function Preview({ block }: { block: Block }) {
  return (
    <div className="pointer-events-none max-h-44 overflow-hidden rounded border border-border bg-white text-neutral-900" aria-hidden="true">
      <BlockRenderer blocks={[{ ...block, children: undefined }]} ctx={NO_PRODUCTS} editing />
    </div>
  );
}

export function SectionDesigner({ canEditCode, onInsert, onClose }: Props) {
  const h = useHistory(useMemo(() => [makeRoot(newBlock)], []));
  const tree = h.blocks;
  const root = tree[0];
  const [sel, setSel] = useState<string>(() => root.id);
  const [name, setName] = useState("My section");
  const [drag, setDrag] = useState<Drag | null>(null);
  const [over, setOver] = useState<Over>(null);
  const [live, setLive] = useState("");
  const [msg, setMsg] = useState<{ tone: "ok" | "err"; text: string } | null>(null);
  const [previewMode, setPreview] = useState<null | "desktop" | "mobile">(null);
  const treeRef = useRef(tree);
  /** Element to refocus after a keyboard structural change re-renders the canvas. */
  const refocus = useRef<string | null>(null);
  useEffect(() => {
    treeRef.current = tree;
  }, [tree]);
  useEffect(() => {
    const id = refocus.current;
    if (!id) return;
    refocus.current = null;
    const el = document.querySelector<HTMLElement>(`[data-designer-id="${CSS.escape(id)}"]`) ?? document.querySelector<HTMLElement>("[data-designer-id]");
    el?.focus();
  }, [tree]);
  const selected = findBlock(tree, sel) ?? root;
  const count = elementCount(tree);
  /* Undo/redo can empty the design while previewing: the preview simply ends then. */
  const preview = count ? previewMode : null;
  const items = useMemo(() => PALETTE.filter((p) => canEditCode || !p.codeOnly), [canEditCode]);

  const say = useCallback((text: string, tone: "ok" | "err" = "ok") => {
    setMsg({ tone, text });
    setLive(text);
  }, []);

  /** Apply a tree operation result; surfaces the structural error in plain words. */
  const apply = useCallback(
    (r: TreeResult, doneText: string, focusId?: string, restoreFocus = false) => {
      if (!r.ok) return say(r.error, "err");
      const next = r.tree;
      h.commit(() => next);
      if (focusId) setSel(focusId);
      if (restoreFocus) refocus.current = focusId ?? null;
      say(doneText);
    },
    [h, say],
  );

  const addFromPalette = useCallback(
    (item: PaletteItem, spot: ReturnType<typeof resolveDrop> = null) => {
      const b = build(item);
      if (!b) return;
      const t = treeRef.current;
      let s = spot;
      if (!s) {
        // Click-to-add: inside the selected container, else right after the selected element, else at the end.
        const cur = findBlock(t, sel);
        s = cur ? resolveDrop(t, cur.id, isContainerType(cur.type) ? "inside" : "after") : null;
      }
      apply(addElement(t, b, s), `Added ${item.label}`, b.id);
    },
    [apply, sel],
  );

  const doMove = useCallback(
    (id: string, pos: DropPosition, targetId: string) => {
      const t = treeRef.current;
      if (id === targetId) return;
      const spot = resolveDrop(t, targetId, pos);
      if (!spot) return say("It can't go there", "err");
      apply(moveElement(t, id, spot), "Moved", id);
    },
    [apply, say],
  );

  const remove = useCallback(
    (id: string, restoreFocus = false) => {
      if (id === rootId(treeRef.current)) return;
      h.commit((t) => deleteElement(t, id));
      setSel(root.id);
      if (restoreFocus) refocus.current = root.id;
      say("Deleted");
    },
    [h, root.id, say],
  );

  /* ---------- drag and drop ---------- */
  const positionFor = (e: React.DragEvent, block: Block): DropPosition => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const y = (e.clientY - r.top) / Math.max(1, r.height);
    if (isContainerType(block.type)) return block.id === root.id || (y > 0.2 && y < 0.8) ? "inside" : y <= 0.2 ? "before" : "after";
    return y < 0.5 ? "before" : "after";
  };
  const onDragOver = (e: React.DragEvent, block: Block) => {
    if (!drag) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = drag.kind === "new" ? "copy" : "move";
    const pos = positionFor(e, block);
    setOver((o) => (o && o.id === block.id && o.pos === pos ? o : { id: block.id, pos }));
  };
  const onDrop = (e: React.DragEvent, block: Block) => {
    if (!drag) return;
    e.preventDefault();
    e.stopPropagation();
    const pos = positionFor(e, block);
    const d = drag;
    setDrag(null);
    setOver(null);
    if (d.kind === "new") {
      const spot = resolveDrop(treeRef.current, block.id, pos);
      if (!spot) return say("It can't go there", "err");
      addFromPalette(d.item, spot);
    } else doMove(d.id, pos, block.id);
  };
  const endDrag = () => {
    setDrag(null);
    setOver(null);
  };

  /* ---------- keyboard ---------- */
  const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
  const onKeyDown = (e: React.KeyboardEvent, id: string) => {
    if (e.target !== e.currentTarget || typing(e.target)) return;
    const t = treeRef.current;
    const mod = e.ctrlKey || e.metaKey;
    if ((e.key === "Enter" || e.key === " ") && !e.altKey && !mod) {
      e.preventDefault();
      setSel(id);
    } else if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
      e.preventDefault();
      apply(nudge(t, id, e.key === "ArrowUp" ? -1 : 1), e.key === "ArrowUp" ? "Moved up" : "Moved down", id, true);
    } else if (e.altKey && e.key === "ArrowLeft") {
      e.preventDefault();
      apply(outdentElement(t, id), "Moved out of its container", id, true);
    } else if (e.altKey && e.key === "ArrowRight") {
      e.preventDefault();
      apply(indentElement(t, id), "Moved into the next container", id, true);
    } else if (mod && e.key.toLowerCase() === "d") {
      e.preventDefault();
      const r = duplicateElement(t, id);
      apply(r, "Duplicated", r.ok ? r.newId : undefined, true);
    } else if ((e.key === "Delete" || e.key === "Backspace") && id !== root.id) {
      e.preventDefault();
      remove(id, true);
    }
  };
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (typing(e.target) || !(e.ctrlKey || e.metaKey)) return;
      const key = e.key.toLowerCase();
      if (key === "z") {
        e.preventDefault();
        if (e.shiftKey) h.redo();
        else h.undo();
      } else if (key === "y") {
        e.preventDefault();
        h.redo();
      }
    };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [h]);

  /* ---------- finish ---------- */
  const finish = (mode: "save" | "insert") => {
    const r = finishDesign(tree, name);
    if (!r.ok) return say(r.error, "err");
    const s = sanitizeBlocks(r.blocks, canEditCode);
    if (!s.ok) return say(s.error, "err");
    if (mode === "save") {
      const saved = saveSection(r.name, s.blocks);
      if (!saved.ok) return say(saved.error, "err");
      notifySavedChanged();
      say(`Saved "${r.name}" to My sections (Saved tab of the Add panel). It stays in this browser.`);
    } else {
      if (onInsert(s.blocks, r.name)) onClose();
      else say("Could not insert the section. Your design is still here; check the message in the editor and try again.", "err");
    }
  };

  /* ---------- rendering ---------- */
  const nodeUi = (b: Block, siblingsLen: number, index: number): React.ReactNode => {
    const isRoot = b.id === root.id;
    const isSel = sel === b.id;
    const container = isContainerType(b.type);
    const o = over && over.id === b.id ? over.pos : null;
    const p = b.props as { layout?: string; columns?: number; gap?: number; direction?: string };
    const label = isRoot ? "Section" : describeBlock(b);
    const def = PALETTE.find((x) => x.type === b.type && (!x.presets || x.presets.layout === p.layout)) ?? PALETTE.find((x) => x.type === b.type);
    const kids = b.children ?? [];
    const layoutStyle: React.CSSProperties | undefined = container
      ? p.layout === "columns"
        ? { display: "grid", gridTemplateColumns: `repeat(${p.columns ?? 2}, minmax(0, 1fr))`, gap: 8 }
        : p.layout === "grid"
          ? { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))", gap: 8 }
          : { display: "flex", flexDirection: p.direction === "row" ? "row" : "column", flexWrap: "wrap", gap: 8 }
      : undefined;
    return (
      <div
        key={b.id}
        role="group"
        aria-label={`${label}${container ? `, container with ${kids.length} element${kids.length === 1 ? "" : "s"}` : ""}. Position ${index + 1} of ${siblingsLen}`}
        tabIndex={0}
        data-designer-id={b.id}
        draggable={!isRoot}
        onDragStart={(e) => {
          if (isRoot) return;
          e.stopPropagation();
          e.dataTransfer.setData(MIME, b.id);
          e.dataTransfer.effectAllowed = "move";
          setDrag({ kind: "move", id: b.id });
          setSel(b.id);
        }}
        onDragEnd={endDrag}
        onDragOver={(e) => onDragOver(e, b)}
        onDrop={(e) => onDrop(e, b)}
        onClick={(e) => {
          e.stopPropagation();
          setSel(b.id);
        }}
        onFocus={(e) => {
          if (e.target === e.currentTarget) setSel(b.id);
        }}
        onKeyDown={(e) => onKeyDown(e, b.id)}
        className={cn(
          "relative rounded-lg border bg-surface p-2 outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring",
          isSel ? "border-accent ring-2 ring-accent/40" : "border-border hover:border-border-strong",
          drag?.kind === "move" && drag.id === b.id && "opacity-40",
          o === "inside" && "bg-accent-soft/30 ring-2 ring-accent",
        )}
      >
        {o === "before" && <span aria-hidden className="absolute -top-1.5 left-0 right-0 z-10 h-1 rounded bg-accent" />}
        {o === "after" && <span aria-hidden className="absolute -bottom-1.5 left-0 right-0 z-10 h-1 rounded bg-accent" />}
        <div className="mb-1.5 flex items-center gap-1.5 text-xs">
          {!isRoot && <Icon name="grip" className="h-4 w-4 shrink-0 cursor-grab text-muted" />}
          <Icon name={def?.icon ?? "section"} className="h-4 w-4 shrink-0 text-accent" />
          <span className="min-w-0 flex-1 truncate font-medium text-text">{label}</span>
          {container && <span className="shrink-0 text-muted">{p.layout === "columns" ? `${p.columns ?? 2} columns` : p.layout ?? "stack"}</span>}
          {isSel && !isRoot && (
            <span className="flex shrink-0 items-center gap-0.5" role="toolbar" aria-label={`Actions for ${label}`}>
              <Tool label="Move up" icon="up" disabled={index === 0} onClick={() => apply(nudge(tree, b.id, -1), "Moved up", b.id)} />
              <Tool label="Move down" icon="down" disabled={index === siblingsLen - 1} onClick={() => apply(nudge(tree, b.id, 1), "Moved down", b.id)} />
              <Tool label="Move out of container" icon="outdent" onClick={() => apply(outdentElement(tree, b.id), "Moved out of its container", b.id)} />
              <Tool label="Move into next container" icon="indent" onClick={() => apply(indentElement(tree, b.id), "Moved into the next container", b.id)} />
              <Tool
                label="Duplicate"
                icon="copy"
                onClick={() => {
                  const r = duplicateElement(tree, b.id);
                  apply(r, "Duplicated", r.ok ? r.newId : undefined);
                }}
              />
              <Tool label="Delete" icon="trash" danger onClick={() => remove(b.id)} />
            </span>
          )}
        </div>
        {container ? (
          <div style={layoutStyle} className={cn("min-h-12 rounded-md", kids.length === 0 && "grid place-items-center border border-dashed border-border p-3")}>
            {kids.length === 0 ? <span className="text-center text-xs text-muted">Drop elements here, or pick one on the left.</span> : kids.map((k, i) => nodeUi(k, kids.length, i))}
          </div>
        ) : (
          <Preview block={b} />
        )}
      </div>
    );
  };

  return (
    <Overlay
      title="Design your own section"
      onClose={onClose}
      variant="full"
      z={130}
      footer={
        <>
          <div className="mr-auto flex items-center gap-1">
            <Button type="button" variant="ghost" size="sm" disabled={!h.canUndo} onClick={h.undo} aria-label="Undo">
              <Icon name="undo" className="h-4 w-4" /> Undo
            </Button>
            <Button type="button" variant="ghost" size="sm" disabled={!h.canRedo} onClick={h.redo} aria-label="Redo">
              <Icon name="redo" className="h-4 w-4" /> Redo
            </Button>
          </div>
          {msg && (
            <p role="status" className={cn("max-w-md text-sm", msg.tone === "err" ? "text-danger" : "text-muted")}>
              {msg.text}
            </p>
          )}
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="button" variant="secondary" disabled={!count} onClick={() => finish("save")}>
            Save to my sections
          </Button>
          <Button type="button" disabled={!count} onClick={() => finish("insert")}>
            Insert into page
          </Button>
        </>
      }
    >
      <div className="grid min-h-full grid-cols-1 lg:h-[calc(100dvh-9rem)] lg:min-h-0 lg:grid-cols-[15rem_minmax(0,1fr)_20rem]">
        {/* Palette */}
        <section aria-label="Elements" className="min-h-0 overflow-y-auto border-b border-border p-3 lg:border-b-0 lg:border-r">
          <label className="mb-3 block text-xs font-semibold uppercase tracking-wide text-muted">
            Section name
            <input
              value={name}
              onChange={(e) => setName(e.target.value.slice(0, 60))}
              className="mt-1 h-9 w-full rounded-md border border-border-strong bg-surface px-2 text-sm font-normal normal-case tracking-normal text-text focus-visible:outline-2 focus-visible:outline-ring"
            />
          </label>
          <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">Elements</h3>
          <p className="mb-2 text-xs text-muted">Drag onto the canvas, or press Add. Added elements go inside the selected container.</p>
          <ul className="grid grid-cols-2 gap-2 lg:grid-cols-1">
            {items.map((it) => (
              <li key={it.key} className="flex items-stretch gap-1">
                <div
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData(MIME, it.key);
                    e.dataTransfer.effectAllowed = "copy";
                    setDrag({ kind: "new", item: it });
                  }}
                  onDragEnd={endDrag}
                  title={`Drag ${it.label} onto the canvas`}
                  className="flex min-w-0 flex-1 cursor-grab items-center gap-2 rounded-lg border border-border p-2 hover:border-accent active:cursor-grabbing"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-surface-muted text-accent">
                    <Icon name={it.icon} className="h-4 w-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{it.label}</span>
                    <span className="hidden truncate text-xs text-muted lg:block">{it.hint}</span>
                  </span>
                </div>
                <button
                  type="button"
                  aria-label={`Add ${it.label}`}
                  title={`Add ${it.label}`}
                  onClick={() => addFromPalette(it)}
                  className="shrink-0 rounded-lg border border-border px-2 text-muted hover:border-accent hover:text-text focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <Icon name="plus" className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        </section>

        {/* Canvas */}
        <section aria-label="Design canvas" className="min-h-0 overflow-y-auto bg-surface-muted/40 p-4" onClick={() => setSel(root.id)}>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold">Canvas</h3>
            <span className="text-xs text-muted">Alt+Arrows move the selected element. Ctrl+D duplicates, Delete removes.</span>
            <span className="ml-auto flex gap-1" role="group" aria-label="Preview">
              <Button type="button" size="sm" variant="secondary" disabled={!count && !preview} onClick={() => setPreview(preview ? null : "desktop")}>
                <Icon name="eye" className="h-4 w-4" /> {preview ? "Back to editing" : "Real preview"}
              </Button>
              {preview && (
                <Button type="button" size="sm" variant="ghost" onClick={() => setPreview(preview === "desktop" ? "mobile" : "desktop")}>
                  {preview === "desktop" ? "Show phone" : "Show computer"}
                </Button>
              )}
            </span>
          </div>
          {preview ? <BlocksPreview blocks={tree} device={preview} height={480} /> : <div className="mx-auto max-w-3xl">{nodeUi(root, 1, 0)}</div>}
        </section>

        {/* Properties */}
        <aside aria-label="Element settings" className="min-h-0 overflow-hidden border-t border-border lg:border-l lg:border-t-0">
          <div className="flex h-full min-h-0 flex-col">
            <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2 text-xs text-muted">
              <span className="truncate">{selected.id === root.id ? "Editing the whole section (background, spacing, width, layout)" : "Editing the selected element"}</span>
              {selected.id !== root.id && (
                <button type="button" onClick={() => setSel(root.id)} className="shrink-0 text-accent hover:underline focus-visible:outline-2 focus-visible:outline-ring">
                  Section settings
                </button>
              )}
            </div>
            <div className="min-h-0 flex-1">
              <Inspector
                key={selected.id}
                block={selected}
                issues={[]}
                canEditCode={canEditCode}
                onProp={(id, n, v) => h.commit((t) => setProp(t, id, n, v), `${id}:${n}`)}
                onStyle={(id, n, v) => h.commit((t) => setStyleProp(t, id, n, v), `${id}:style:${n}`)}
                onProps={(id, values) => h.commit((t) => Object.entries(values).reduce((acc, [k, v]) => setProp(acc, id, k, v), t))}
              />
            </div>
          </div>
        </aside>
      </div>
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {live}
      </div>
    </Overlay>
  );
}

function Tool({ label, icon, onClick, disabled, danger }: { label: string; icon: string; onClick: () => void; disabled?: boolean; danger?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className={cn("rounded p-1 text-muted hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-40", danger ? "hover:text-danger" : "hover:text-text")}
    >
      <Icon name={icon} className="h-4 w-4" />
    </button>
  );
}
