"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BlockRenderer } from "@/components/blocks/registry";
import { describeBlock, newBlock } from "@/components/blocks/registry";
import { findBlock, findLocation, isContainerType, type Block, type TreeResult } from "@/components/blocks/tree";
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
  adjustColumns,
  classifyZone,
  deleteElement,
  deleteMany,
  duplicateElement,
  duplicateMany,
  elementCount,
  finishDesign,
  indentElement,
  makeRoot,
  moveElement,
  moveMany,
  nudge,
  outdentElement,
  resolveCellDrop,
  resolveDrop,
  rootId,
  setGap,
  setProp,
  setStyleProp,
  type DropPosition,
  type PaletteItem,
  type Spot,
} from "./model";

type Props = {
  canEditCode: boolean;
  /** Returns true when the blocks were added; the designer stays open otherwise. */
  onInsert: (blocks: Block[], name: string) => boolean;
  onClose: () => void;
};

/** What is being dragged: a palette item or an element already in the design. */
type Drag = { kind: "new"; item: PaletteItem } | { kind: "move"; id: string };
/** `cell` is set when hovering the "inside" zone of a columns/grid container: which cell the drop would land in. */
type Over = { id: string; pos: DropPosition; cell?: number } | null;

const HINTS: Record<string, string> = {
  stack: "Drop here to stack elements top to bottom.",
  columns: "Drop here, then choose a column for precise placement.",
  grid: "Drop here to add a tile to the grid.",
};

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
  const [zoom, setZoom] = useState(1);
  const [rawMulti, setMulti] = useState<ReadonlySet<string>>(new Set());
  const [renaming, setRenaming] = useState(false);
  const [quickAdd, setQuickAdd] = useState<{ spot: Spot | null; query: string } | null>(null);
  const treeRef = useRef(tree);
  /** Element to refocus after a keyboard structural change re-renders the canvas. */
  const refocus = useRef<string | null>(null);
  useEffect(() => {
    treeRef.current = tree;
  }, [tree]);
  /** Undo/redo (and any other out-of-band tree swap) can leave `rawMulti` pointing at ids that no longer exist. */
  const multi = useMemo<ReadonlySet<string>>(() => {
    const next = [...rawMulti].filter((id) => findBlock(tree, id));
    return next.length === rawMulti.size ? rawMulti : new Set(next);
  }, [rawMulti, tree]);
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

  /* ---------- multi-select ---------- */
  const toggleMulti = useCallback(
    (id: string) => {
      if (id === root.id) return;
      setMulti((cur) => {
        const next = new Set(cur);
        if (next.has(id)) next.delete(id);
        else {
          if (next.size === 0 && sel !== root.id && sel !== id) next.add(sel);
          next.add(id);
        }
        return next;
      });
    },
    [root.id, sel],
  );
  const selection = multi.size > 1 ? [...multi] : [];
  const bulkDelete = useCallback(() => {
    const ids = [...multi];
    h.commit((t) => deleteMany(t, ids));
    setMulti(new Set());
    setSel(root.id);
    say(`Deleted ${ids.length} elements`);
  }, [h, multi, root.id, say]);
  const bulkDuplicate = useCallback(() => {
    const ids = [...multi];
    const r = duplicateMany(treeRef.current, ids);
    if (!r.ok) return say(r.error, "err");
    h.commit(() => r.tree);
    setMulti(new Set(r.newIds ?? []));
    say(`Duplicated ${ids.length} elements`);
  }, [h, multi, say]);

  /* ---------- drag and drop ---------- */
  /** For a columns/grid container, which cell the pointer's x position falls in (0-based, clamped to child count + 1). */
  const cellFor = (e: React.DragEvent, block: Block): number | undefined => {
    const p = block.props as { layout?: string; columns?: number };
    if (p.layout !== "columns" && p.layout !== "grid") return undefined;
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const cols = Math.max(1, p.columns ?? (block.children?.length || 1));
    const x = (e.clientX - r.left) / Math.max(1, r.width);
    return Math.max(0, Math.min(block.children?.length ?? 0, Math.floor(x * cols)));
  };
  const positionFor = (e: React.DragEvent, block: Block): DropPosition => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const ratio = (e.clientY - r.top) / Math.max(1, r.height);
    if (block.id === root.id) return "inside";
    return classifyZone(ratio, isContainerType(block.type));
  };
  const onDragOver = (e: React.DragEvent, block: Block) => {
    if (!drag) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = drag.kind === "new" ? "copy" : "move";
    const pos = positionFor(e, block);
    const cell = pos === "inside" ? cellFor(e, block) : undefined;
    setOver((o) => (o && o.id === block.id && o.pos === pos && o.cell === cell ? o : { id: block.id, pos, cell }));
  };
  const onDrop = (e: React.DragEvent, block: Block) => {
    if (!drag) return;
    e.preventDefault();
    e.stopPropagation();
    const pos = positionFor(e, block);
    const cell = pos === "inside" ? cellFor(e, block) : undefined;
    const d = drag;
    setDrag(null);
    setOver(null);
    const spot = pos === "inside" && cell !== undefined ? resolveCellDrop(treeRef.current, block.id, cell) : resolveDrop(treeRef.current, block.id, pos);
    if (!spot) return say("It can't go there", "err");
    if (d.kind === "new") addFromPalette(d.item, spot);
    else if (selection.length > 1 && selection.includes(d.id)) {
      const r = moveMany(treeRef.current, selection, spot);
      if (r.ok) {
        h.commit(() => r.tree);
        say(`Moved ${selection.length} elements`);
      } else say(r.error, "err");
    } else {
      if (d.id === block.id) return;
      apply(moveElement(treeRef.current, d.id, spot), "Moved", d.id);
    }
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
    } else if (e.key === "/" && !mod) {
      e.preventDefault();
      openQuickAdd();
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

  /* ---------- breadcrumb: the container path from the root down to the selected element ---------- */
  const breadcrumb = useMemo(() => {
    const chain: Block[] = [];
    let cur: Block | null = selected;
    while (cur) {
      chain.unshift(cur);
      if (cur.id === root.id) break;
      const loc = findLocation(tree, cur.id);
      cur = loc?.parentId ? (findBlock(tree, loc.parentId) ?? null) : null;
    }
    return chain;
  }, [tree, selected, root.id]);

  /* ---------- quick add via "/" ---------- */
  const quickAddItems = useMemo(() => {
    if (!quickAdd) return [];
    const q = quickAdd.query.trim().toLowerCase();
    return q ? items.filter((it) => it.label.toLowerCase().includes(q)) : items;
  }, [quickAdd, items]);
  const openQuickAdd = useCallback(() => {
    const t = treeRef.current;
    const cur = findBlock(t, sel) ?? root;
    const spot = resolveDrop(t, cur.id, isContainerType(cur.type) ? "inside" : "after");
    setQuickAdd({ spot, query: "" });
  }, [sel, root]);

  /* ---------- rendering ---------- */
  const nodeUi = (b: Block, siblingsLen: number, index: number): React.ReactNode => {
    const isRoot = b.id === root.id;
    const isSel = sel === b.id || multi.has(b.id);
    const container = isContainerType(b.type);
    const o = over && over.id === b.id ? over : null;
    const p = b.props as { layout?: string; columns?: number; gap?: number; direction?: string };
    const label = isRoot ? "Section" : describeBlock(b);
    const def = PALETTE.find((x) => x.type === b.type && (!x.presets || x.presets.layout === p.layout)) ?? PALETTE.find((x) => x.type === b.type);
    const kids = b.children ?? [];
    const cellLayout = container && (p.layout === "columns" || p.layout === "grid");
    const layoutStyle: React.CSSProperties | undefined = container
      ? p.layout === "columns"
        ? { display: "grid", gridTemplateColumns: `repeat(${p.columns ?? 2}, minmax(0, 1fr))`, gap: p.gap ?? 8 }
        : p.layout === "grid"
          ? { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))", gap: p.gap ?? 8 }
          : { display: "flex", flexDirection: p.direction === "row" ? "row" : "column", flexWrap: "wrap", gap: p.gap ?? 8 }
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
          if (!multi.has(b.id)) setSel(b.id);
        }}
        onDragEnd={endDrag}
        onDragOver={(e) => onDragOver(e, b)}
        onDrop={(e) => onDrop(e, b)}
        onClick={(e) => {
          e.stopPropagation();
          if (!isRoot && (e.shiftKey || e.ctrlKey || e.metaKey)) toggleMulti(b.id);
          else {
            setMulti(new Set());
            setSel(b.id);
          }
        }}
        onFocus={(e) => {
          if (e.target === e.currentTarget) setSel(b.id);
        }}
        onKeyDown={(e) => onKeyDown(e, b.id)}
        className={cn(
          "relative rounded-lg border bg-surface p-2 outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring",
          isSel ? "border-accent ring-2 ring-accent/40" : "border-border hover:border-border-strong",
          drag?.kind === "move" && drag.id === b.id && "opacity-40",
          o?.pos === "inside" && o.cell === undefined && "bg-accent-soft/30 ring-2 ring-accent",
        )}
      >
        {o?.pos === "before" && <span aria-hidden className="absolute -top-1.5 left-0 right-0 z-10 h-1 rounded-full bg-accent shadow-[0_0_0_3px_var(--color-accent-soft,rgba(0,0,0,0.08))]" />}
        {o?.pos === "after" && <span aria-hidden className="absolute -bottom-1.5 left-0 right-0 z-10 h-1 rounded-full bg-accent shadow-[0_0_0_3px_var(--color-accent-soft,rgba(0,0,0,0.08))]" />}
        <div className="mb-1.5 flex items-center gap-1.5 text-xs">
          {!isRoot && <Icon name="grip" className="h-4 w-4 shrink-0 cursor-grab text-muted" />}
          <Icon name={def?.icon ?? "section"} className="h-4 w-4 shrink-0 text-accent" />
          {isRoot && renaming ? (
            <input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value.slice(0, 60))}
              onBlur={() => setRenaming(false)}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === "Enter" || e.key === "Escape") setRenaming(false);
              }}
              onClick={(e) => e.stopPropagation()}
              className="min-w-0 flex-1 rounded border border-accent bg-surface px-1 py-0.5 text-xs font-medium text-text focus-visible:outline-none"
            />
          ) : (
            <span
              className="min-w-0 flex-1 truncate font-medium text-text"
              onDoubleClick={(e) => {
                if (!isRoot) return;
                e.stopPropagation();
                setRenaming(true);
              }}
              title={isRoot ? "Double-click to rename" : undefined}
            >
              {isRoot ? name : label}
            </span>
          )}
          {container && (
            <span className="shrink-0 text-muted">{p.layout === "columns" ? `${p.columns ?? 2} columns` : p.layout ?? "stack"}</span>
          )}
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
        {container && (p.layout === "columns" || p.layout === "grid") && isSel && (
          <div className="mb-1.5 flex flex-wrap items-center gap-2 rounded bg-surface-muted px-2 py-1 text-xs text-muted" onClick={(e) => e.stopPropagation()}>
            {p.layout === "columns" && (
              <span className="flex items-center gap-1">
                Columns
                <button type="button" className="rounded border border-border px-1 hover:border-accent" disabled={(p.columns ?? 2) <= 1} onClick={() => h.commit((t) => adjustColumns(t, b.id, -1))}>
                  −
                </button>
                <span className="w-4 text-center text-text">{p.columns ?? 2}</span>
                <button type="button" className="rounded border border-border px-1 hover:border-accent" disabled={(p.columns ?? 2) >= 6} onClick={() => h.commit((t) => adjustColumns(t, b.id, 1))}>
                  +
                </button>
              </span>
            )}
            <span className="flex items-center gap-1">
              Gap
              <input
                type="range"
                min={0}
                max={64}
                step={4}
                value={p.gap ?? 8}
                onChange={(e) => h.commit((t) => setGap(t, b.id, Number(e.target.value)))}
                className="h-1 w-20 accent-[var(--color-accent,#1b7f6b)]"
              />
              <span className="w-6 text-text">{p.gap ?? 8}</span>
            </span>
          </div>
        )}
        {container ? (
          <div style={layoutStyle} className={cn("min-h-12 rounded-md", kids.length === 0 && "grid place-items-center border border-dashed border-border p-3")}>
            {kids.length === 0 ? (
              <span className="text-center text-xs text-muted">{HINTS[p.layout ?? "stack"] ?? HINTS.stack}</span>
            ) : (
              kids.map((k, i) => (
                <div key={k.id} className="relative">
                  {cellLayout && o?.pos === "inside" && o.cell === i && (
                    <span aria-hidden className="pointer-events-none absolute -inset-1 z-10 rounded-md ring-2 ring-accent" />
                  )}
                  {nodeUi(k, kids.length, i)}
                </div>
              ))
            )}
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
        <section
          aria-label="Design canvas"
          className="relative min-h-0 overflow-y-auto bg-surface-muted/40 p-4"
          onClick={() => {
            setSel(root.id);
            setMulti(new Set());
          }}
        >
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold">Canvas</h3>
            <span className="text-xs text-muted">Alt+Arrows move. Ctrl+D duplicates. Shift/Ctrl+click multi-selects. Press / to quick-add.</span>
            <span className="ml-auto flex items-center gap-2" role="group" aria-label="Preview">
              {!preview && (
                <span className="flex items-center gap-1" role="group" aria-label="Zoom">
                  <button type="button" className="rounded border border-border px-1.5 text-xs text-muted hover:border-accent" onClick={(e) => (e.stopPropagation(), setZoom((z) => Math.max(0.5, +(z - 0.1).toFixed(2))))}>
                    −
                  </button>
                  <button type="button" className="rounded border border-border px-1.5 text-xs text-muted hover:border-accent" title="Fit to 100%" onClick={(e) => (e.stopPropagation(), setZoom(1))}>
                    {Math.round(zoom * 100)}%
                  </button>
                  <button type="button" className="rounded border border-border px-1.5 text-xs text-muted hover:border-accent" onClick={(e) => (e.stopPropagation(), setZoom((z) => Math.min(1.5, +(z + 0.1).toFixed(2))))}>
                    +
                  </button>
                </span>
              )}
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
          {!preview && breadcrumb.length > 0 && (
            <nav aria-label="Container path" className="mb-2 flex flex-wrap items-center gap-1 text-xs text-muted">
              {breadcrumb.map((b, i) => (
                <span key={b.id} className="flex items-center gap-1">
                  {i > 0 && <span aria-hidden>/</span>}
                  <button
                    type="button"
                    className={cn("rounded px-1 hover:underline", b.id === sel && "font-semibold text-text")}
                    onClick={() => {
                      setSel(b.id);
                      setMulti(new Set());
                    }}
                  >
                    {b.id === root.id ? name : describeBlock(b)}
                  </button>
                </span>
              ))}
            </nav>
          )}
          {selection.length > 1 && (
            <div className="mb-2 flex items-center gap-2 rounded-md border border-accent bg-accent-soft/30 px-2 py-1 text-xs" onClick={(e) => e.stopPropagation()}>
              <span className="text-text">{selection.length} selected</span>
              <button type="button" className="rounded border border-border px-2 py-0.5 hover:border-accent" onClick={bulkDuplicate}>
                Duplicate all
              </button>
              <button type="button" className="rounded border border-danger/40 px-2 py-0.5 text-danger hover:border-danger" onClick={bulkDelete}>
                Delete all
              </button>
              <button type="button" className="ml-auto text-muted hover:underline" onClick={() => setMulti(new Set())}>
                Clear
              </button>
            </div>
          )}
          {quickAdd && (
            <div className="absolute left-4 top-16 z-20 w-64 rounded-lg border border-border-strong bg-surface p-2 shadow-lg" onClick={(e) => e.stopPropagation()}>
              <input
                autoFocus
                placeholder="Quick add: type to filter, Enter to add, Esc to close"
                value={quickAdd.query}
                onChange={(e) => setQuickAdd((q) => (q ? { ...q, query: e.target.value } : q))}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    e.preventDefault();
                    setQuickAdd(null);
                  } else if (e.key === "Enter" && quickAddItems[0]) {
                    e.preventDefault();
                    addFromPalette(quickAddItems[0], quickAdd.spot);
                    setQuickAdd(null);
                  }
                }}
                className="h-8 w-full rounded border border-border bg-surface px-2 text-sm text-text focus-visible:outline-2 focus-visible:outline-ring"
              />
              <ul className="mt-1 max-h-48 overflow-y-auto">
                {quickAddItems.map((it) => (
                  <li key={it.key}>
                    <button
                      type="button"
                      className="flex w-full items-center gap-2 rounded px-2 py-1 text-left text-sm hover:bg-surface-muted"
                      onClick={() => {
                        addFromPalette(it, quickAdd.spot);
                        setQuickAdd(null);
                      }}
                    >
                      <Icon name={it.icon} className="h-4 w-4 text-accent" /> {it.label}
                    </button>
                  </li>
                ))}
                {quickAddItems.length === 0 && <li className="px-2 py-1 text-sm text-muted">No match</li>}
              </ul>
            </div>
          )}
          {preview ? (
            <BlocksPreview blocks={tree} device={preview} height={480} />
          ) : (
            <div className="mx-auto max-w-3xl origin-top transition-transform" style={{ transform: `scale(${zoom})` }}>
              {nodeUi(root, 1, 0)}
            </div>
          )}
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
