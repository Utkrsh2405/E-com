"use client";

import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useSetAdminChromeHidden } from "@/components/admin/AdminFrame";
import { DATA_BLOCK_TYPES, type Block } from "@/components/blocks/registry";
import { CUSTOM_CODE_TYPE, MAX_CUSTOM_CODE_BLOCKS } from "@/components/blocks/custom-code-limits";
import { findLocation, flatten, mapBlock } from "@/components/blocks/tree";
import { Canvas, type Device, type Zoom } from "@/components/admin/page-editor/Canvas";
import { Breadcrumbs } from "@/components/admin/page-editor/canvas/Breadcrumbs";
import { UploadTray } from "@/components/admin/page-editor/canvas/UploadTray";
import { dragStore } from "@/components/admin/page-editor/dnd/store";
import type { DropSpot } from "@/components/admin/page-editor/dnd/geometry";
import { FieldEnvContext } from "@/components/admin/page-editor/fields/env";
import { useLayerFlags, withoutHidden } from "@/components/admin/page-editor/layers/useLayerFlags";
import { attachShortcuts, type ShortcutHandlers } from "@/components/admin/page-editor/shortcuts";
import { Toasts, useToasts } from "@/components/admin/page-editor/Toasts";
import { TopBar } from "@/components/admin/page-editor/TopBar";
import { useBlockOps } from "@/components/admin/page-editor/useBlockOps";
import { useHistory } from "@/components/admin/page-editor/useHistory";
import { usePageActions } from "@/components/admin/page-editor/usePageActions";
import { useSelection } from "@/components/admin/page-editor/useSelection";
import { withStyle, type CollectionOption } from "@/components/admin/page-editor/util";
import { blockIssues } from "@/components/admin/page-editor/validate";
import { Button, cn } from "@/components/ui";
import { AddPanel, AddSectionGallery, BlockPicker, ConfirmDialog, SectionDesigner, HelpDrawer, HistoryDrawer, Inspector, LayersPanel, PageSettingsPanel, PresetsPanel, PublishPanel, StarterChooser, ThemePanel, Tour, preload } from "@/components/admin/page-editor/lazy";
import { niceName } from "@/components/admin/page-editor/simple/outline";
import { SectionsOutline } from "@/components/admin/page-editor/simple/SectionsOutline";
import { useInsertFlash } from "@/components/admin/page-editor/canvas/useInsertFlash";
import { ModeSwitch } from "@/components/admin/page-editor/simple/ModeSwitch";
import { readMode, tourDone, writeMode, type EditorMode } from "@/components/admin/page-editor/simple/mode";
import { reloadEditor } from "@/components/admin/page-editor/simple/reload";
import { SimpleInspector } from "@/components/admin/page-editor/simple/SimpleInspector";
import { SimpleTopBar } from "@/components/admin/page-editor/simple/SimpleTopBar";
import { liveUrl as liveUrlOf } from "@/components/admin/page-editor/simple/status";
import { summarizeChanges } from "@/components/admin/page-editor/simple/diff";
import { computeTips } from "@/components/admin/page-editor/simple/tips";
import { TipsPanel } from "@/components/admin/page-editor/simple/TipsPanel";
import { applyStarter, restoreOriginal } from "@/lib/pages/revision-actions";
import { getPreviewData } from "@/lib/pages/actions";
import { DEFAULT_COLORS, DEFAULT_THEME, themeCss, type ThemeSettings } from "@/lib/pages/theme-shared";
import type { ProductCardData } from "@/lib/shop/data";

type Props = {
  id: string;
  type: "HOME" | "CUSTOM_PAGE";
  slug: string | null;
  isPublished: boolean;
  hasDraft: boolean;
  initialBlocks: Block[];
  collections?: CollectionOption[];
  /** Session holds pages:code (UI hint only: the server action enforces it). */
  canEditCode?: boolean;
  /** From aiEnabledFor("pages"): false shows the AI button as a link to Settings > AI. */
  aiEnabled?: boolean;
  /** Saved global theme (used for the live canvas preview and the Theme panel). */
  theme?: ThemeSettings;
  /** Blocks of the live (published) version, for the "what will change" summary. */
  publishedBlocks?: Block[] | null;
  /** Open the "Pick a starting point" chooser on load (from the pages list "Use a design" shortcut). */
  openStarter?: boolean;
};

const isDataBlock = (b: Block) => (DATA_BLOCK_TYPES as readonly string[]).includes(b.type);
const NO_COLLECTIONS: CollectionOption[] = [];

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

type LeftTab = "layers" | "add";
type RightPanel = "settings" | "theme" | null;

export function PageEditor({ id, type, slug, isPublished, hasDraft, initialBlocks, collections = NO_COLLECTIONS, canEditCode = false, aiEnabled = false, theme: initialTheme = DEFAULT_THEME, publishedBlocks = null, openStarter = false }: Props) {
  const history = useHistory(initialBlocks);
  const { blocks, undo, redo } = history;
  const rawCommit = history.commit;
  const [device, setDevice] = useState<Device>("desktop");
  const [zoom, setZoom] = useState<Zoom>("fit");
  const [mobileTab, setMobileTab] = useState<"layers" | "canvas" | "inspector">("canvas");
  const [leftTab, setLeftTab] = useState<LeftTab>("layers");
  const [panel, setPanel] = useState<RightPanel>(null);
  const [preview, setPreview] = useState(false);
  const [pickerAt, setPickerAt] = useState<DropSpot | null>(null);
  /** Section designer dialog; `spot` is where "Insert into page" lands (undefined = default position). */
  const [designerAt, setDesignerAt] = useState<{ spot?: DropSpot } | null>(null);
  const [products, setProducts] = useState<Record<string, ProductCardData[]>>({});
  const [theme, setTheme] = useState<ThemeSettings>(initialTheme);
  const [savedTheme, setSavedTheme] = useState<ThemeSettings>(initialTheme);
  const [frameDoc, setFrameDoc] = useState<Document | null>(null);
  const [live, setLive] = useState("");
  const [mode, setModeState] = useState<EditorMode>("simple");
  const [helpOpen, setHelpOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [starterOpen, setStarterOpen] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [presetsOpen, setPresetsOpen] = useState(false);
  const [confirmRestore, setConfirmRestore] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [pubBlocks, setPubBlocks] = useState<Block[] | null>(publishedBlocks);
  const simple = mode === "simple";
  const { toasts, push, dismiss } = useToasts();
  const flags = useLayerFlags();

  /* ---------- tree access (always the latest committed tree, even inside one event) ---------- */

  const treeRef = useRef(blocks);
  useEffect(() => {
    treeRef.current = blocks;
  }, [blocks]);
  const getTree = useCallback(() => treeRef.current, []);
  const commit = useCallback(
    (fn: (b: Block[]) => Block[], key?: string) => {
      const next = fn(treeRef.current);
      if (next === treeRef.current) return;
      treeRef.current = next;
      rawCommit(() => next, key);
    },
    [rawCommit],
  );

  /* ---------- selection ---------- */

  const baseSel = useSelection(blocks, initialBlocks[0]?.id ?? null);
  const sel = useMemo(
    () => ({
      ...baseSel,
      select: (bid: string | null, o?: { toggle?: boolean }) => {
        if (bid) setPanel(null);
        baseSel.select(bid, o);
      },
      set: (ids: string[], p?: string | null) => {
        if (ids.length) setPanel(null);
        baseSel.set(ids, p);
      },
    }),
    [baseSel],
  );

  const announce = useCallback((msg: string) => setLive((cur) => (cur === msg ? `${msg}​` : msg)), []);

  /** Expand ancestors in the layers tree and scroll the canvas to the block. */
  const reveal = useCallback(
    (ids: string[]) => {
      const tree = treeRef.current;
      for (const bid of ids) {
        let p = findLocation(tree, bid)?.parentId ?? null;
        for (let g = 0; p && g < 8; g++) {
          flags.expand(p);
          p = findLocation(tree, p)?.parentId ?? null;
        }
      }
      const first = ids[0];
      if (!first) return;
      requestAnimationFrame(() => {
        const el = frameDoc?.querySelector<HTMLElement>(`[data-block-id="${CSS.escape(first)}"]`);
        el?.scrollIntoView({ block: "nearest", behavior: "smooth" });
      });
    },
    [flags, frameDoc],
  );

  const selectFromActions = useCallback(
    (bid: string | null, opts?: { scroll?: boolean; open?: boolean }) => {
      sel.select(bid);
      if (opts?.open) setMobileTab("inspector");
      if (bid && opts?.scroll) reveal([bid]);
    },
    [sel, reveal],
  );

  const actions = usePageActions({ id, blocks, push, select: selectFromActions, initialPublished: isPublished, initialDraft: hasDraft, initialBlocks });
  const { published, draftExists, busy, savedAt, autosaveFailed, dirty, serverErrors } = actions;

  /* ---------- Simple / Advanced mode, first-run helpers ---------- */

  useEffect(() => {
    const m = readMode();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage is only readable after hydration
    setModeState(m);
    if (m === "simple") {
      if (initialBlocks.length === 0 || openStarter) setStarterOpen(true);
      else if (!tourDone()) setTourOpen(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once on mount
  }, []);
  const setMode = useCallback((m: EditorMode) => {
    setModeState(m);
    writeMode(m);
  }, []);
  // The live version equals the editor content whenever the page is published with nothing pending.
  useEffect(() => {
    if (published && !draftExists && !dirty) setPubBlocks(treeRef.current);
  }, [published, draftExists, dirty]);

  /* ---------- derived ---------- */

  const debounced = useDebounced(blocks, 150);
  const errorMap = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const b of flatten(debounced)) {
      const issues = blockIssues(b);
      if (issues.length) m.set(b.id, issues);
    }
    return m;
  }, [debounced]);

  // Server errors apply only while the block is unchanged since the failed request.
  const allErrors = useMemo(() => {
    const m = new Map<string, string[]>(errorMap);
    for (const b of flatten(blocks)) {
      const se = serverErrors.get(b.id);
      if (se && se.block === b) m.set(b.id, [...new Set([...(m.get(b.id) ?? []), ...se.messages])]);
    }
    return m;
  }, [errorMap, serverErrors, blocks]);
  const errorCounts = useMemo(() => new Map([...allErrors].map(([k, v]) => [k, v.length])), [allErrors]);
  const errorIds = useMemo(() => new Set(allErrors.keys()), [allErrors]);

  const flat = useMemo(() => flatten(blocks), [blocks]);
  const selected = flat.find((b) => b.id === sel.primary) ?? null;

  // The canvas follows edits through a deferred value (typing stays responsive); hidden layers are dropped from the preview.
  const canvasTree = useDeferredValue(blocks);
  const display = useMemo(() => withoutHidden(canvasTree, flags.hidden), [canvasTree, flags.hidden]);

  /* ---------- live preview data (server round-trip only for data-driven blocks) ---------- */

  const dataKey = useMemo(
    () => JSON.stringify(flatten(debounced).filter(isDataBlock).map((b) => [b.id, b.type, b.props.collectionSlug, b.props.limit])),
    [debounced],
  );
  const debouncedRef = useRef(debounced);
  useEffect(() => {
    debouncedRef.current = debounced;
  });
  useEffect(() => {
    const t = setTimeout(() => {
      getPreviewData(flatten(debouncedRef.current).filter(isDataBlock))
        .then((r) => {
          if (r.ok) setProducts(r.products);
        })
        .catch(() => {});
    }, 400);
    return () => clearTimeout(t);
  }, [dataKey]);
  const ctx = useMemo(() => ({ products }), [products]);

  /* ---------- block operations ---------- */

  const ops = useBlockOps({
    getTree,
    commit,
    undo,
    sel: baseSel,
    canEditCode,
    isLocked: (bid) => flags.locked.has(bid),
    push,
    announce,
    reveal,
  });

  const setProp = useCallback(
    (bid: string, name: string, value: unknown) => commit((bs) => mapBlock(bs, bid, (b) => ({ ...b, props: { ...b.props, [name]: value } })), `${bid}:${name}`),
    [commit],
  );
  const setStyle = useCallback((bid: string, name: string, value: unknown) => commit((bs) => mapBlock(bs, bid, (b) => withStyle(b, name, value)), `${bid}:style:${name}`), [commit]);
  const setProps = useCallback(
    (bid: string, values: Record<string, unknown>, key?: string) => commit((bs) => mapBlock(bs, bid, (b) => ({ ...b, props: { ...b.props, ...values } })), key),
    [commit],
  );
  const rename = useCallback((bid: string, name: string) => setProp(bid, "label", name), [setProp]);

  const codeCount = useMemo(() => flat.filter((b) => b.type === CUSTOM_CODE_TYPE).length, [flat]);
  const disabledTypes = useMemo(() => {
    const none: Record<string, string> = {};
    if (!canEditCode) return { [CUSTOM_CODE_TYPE]: "Requires the pages:code permission" };
    if (codeCount >= MAX_CUSTOM_CODE_BLOCKS) return { [CUSTOM_CODE_TYPE]: `Limit reached: ${MAX_CUSTOM_CODE_BLOCKS} Custom code blocks per page` };
    return none;
  }, [canEditCode, codeCount]);

  /* ---------- keyboard + drag safety nets (admin document and the canvas iframe) ---------- */

  const handlers: ShortcutHandlers = {
    enabled: () => !preview && !document.querySelector('[aria-modal="true"]'),
    save: () => void actions.save(false),
    undo,
    redo,
    copy: () => void ops.copy(),
    cut: () => void ops.cut(),
    duplicate: () => ops.duplicate(),
    remove: () => ops.remove(),
    escape: ops.selectParent,
    move: ops.moveBy,
    outdent: ops.outdent,
    indent: ops.indent,
    paste: ops.paste,
  };
  const handlersRef = useRef(handlers);
  useEffect(() => {
    handlersRef.current = handlers;
  });
  useEffect(() => attachShortcuts(document, () => handlersRef.current), []);
  useEffect(() => (frameDoc ? attachShortcuts(frameDoc, () => handlersRef.current) : undefined), [frameDoc]);
  useEffect(() => {
    const end = () => setTimeout(dragStore.clear, 0);
    const docs = [document, frameDoc].filter((d): d is Document => !!d);
    for (const d of docs) {
      d.addEventListener("dragend", end, true);
      d.addEventListener("drop", end, true);
    }
    return () => {
      for (const d of docs) {
        d.removeEventListener("dragend", end, true);
        d.removeEventListener("drop", end, true);
      }
    };
  }, [frameDoc]);

  /* ---------- picker + panels ---------- */

  const onToast = useCallback((t: { kind: "ok" | "err" | "info"; text: string }) => push(t), [push]);
  const closePanel = useCallback(() => {
    setPanel(null);
    setTheme(savedTheme); // drop an unsaved theme draft from the live preview
  }, [savedTheme]);
  const themeSaved = useCallback((t: ThemeSettings) => {
    setSavedTheme(t);
    setTheme(t);
  }, []);
  const pickType = useCallback((t: string) => ops.addType(t), [ops]);
  const pickTemplate = useCallback((b: Block[], n: string) => ops.insertTemplate(b, n), [ops]);

  const title = type === "HOME" ? "Home page" : `/pages/${slug}`;
  const issues = selected ? (allErrors.get(selected.id) ?? []) : [];
  const env = useMemo(() => ({ collections }), [collections]);
  const themeStyle = useMemo(() => <style>{themeCss(theme)}</style>, [theme]);

  /* ---------- Simple mode helpers ---------- */

  const themeColors = theme.colors ?? DEFAULT_COLORS;
  const tips = useMemo(() => computeTips(debounced, themeColors), [debounced, themeColors]);
  const summary = useMemo(() => summarizeChanges(published ? pubBlocks : null, blocks), [published, pubBlocks, blocks]);
  const liveUrl = liveUrlOf(type, slug);
  useInsertFlash(frameDoc, blocks);
  const pickSection = useCallback(
    (bid: string) => {
      selectFromActions(bid, { scroll: true });
      if (typeof window !== "undefined" && window.innerWidth < 1024) setMobileTab("canvas");
    },
    [selectFromActions],
  );
  const openColours = useCallback(() => {
    setPanel(null);
    setPresetsOpen(true);
    setMobileTab("inspector");
  }, []);
  const showStarter = useCallback(() => setStarterOpen(true), []);
  const openHistory = useCallback(() => setHistoryOpen(true), []);
  const openHelp = useCallback(() => setHelpOpen(true), []);
  const openSettings = useCallback(() => setPanel("settings"), []);
  const goAdvanced = useCallback(() => setMode("advanced"), [setMode]);
  const askRestore = useCallback(() => setConfirmRestore(true), []);
  const togglePreview = useCallback(() => setPreview((p) => !p), []);
  const askPublish = useCallback(() => setPublishOpen(true), []);
  const addHint = (() => {
    if (!pickerAt || pickerAt.parentId) return undefined;
    if (blocks.length === 0) return undefined;
    if (pickerAt.index <= 0) return "It will be added at the top of your page.";
    const before = blocks[pickerAt.index - 1];
    return before ? `It will be added after ${niceName(before.type)}.` : "It will be added at the end of your page.";
  })();
  const jump = useCallback((bid: string) => selectFromActions(bid, { scroll: true, open: true }), [selectFromActions]);
  const saveFirst = useCallback(async () => {
    if (dirty) await actions.save(false);
  }, [dirty, actions]);
  const useStarter = useCallback(
    async (starterId: string) => {
      const r = await applyStarter(id, starterId);
      if (!r.ok) return r.error;
      reloadEditor();
      return null;
    },
    [id],
  );
  const doRestorePublished = useCallback(async () => {
    setRestoring(true);
    try {
      const r = await restoreOriginal(id);
      if (!r.ok) {
        push({ kind: "err", text: r.error }, 8000);
        setRestoring(false);
        setConfirmRestore(false);
        return;
      }
      reloadEditor();
    } catch {
      push({ kind: "err", text: "Could not restore the published version." }, 8000);
      setRestoring(false);
    }
  }, [id, push]);
  const confirmPublish = useCallback(async () => {
    await actions.publish();
    setPublishOpen(false);
  }, [actions]);
  const modeSwitch = <ModeSwitch mode={mode} onMode={setMode} />;

  const tabBtn = (t: typeof mobileTab, label: string) => (
    <button
      key={t}
      type="button"
      role="tab"
      aria-selected={mobileTab === t}
      onClick={() => setMobileTab(t)}
      className={cn("flex-1 border-b-2 px-3 py-2.5 text-sm font-medium", mobileTab === t ? "border-accent text-text" : "border-transparent text-muted")}
    >
      {label}
    </button>
  );
  const leftBtn = (t: LeftTab, label: string) => (
    <button
      key={t}
      type="button"
      role="tab"
      aria-selected={leftTab === t}
      onClick={() => setLeftTab(t)}
      className={cn("-mb-px flex-1 border-b-2 px-3 py-2 text-sm font-medium", leftTab === t ? "border-accent text-text" : "border-transparent text-muted hover:text-text")}
    >
      {label}
    </button>
  );

  // Full-screen editor: lock the admin shell's body scroll while this component is mounted so the
  // overlay owns the viewport and nothing scrolls behind it; restored automatically on unmount/navigation.
  useEffect(() => {
    const { body } = document;
    const prevOverflow = body.style.overflow;
    body.style.overflow = "hidden";
    return () => {
      body.style.overflow = prevOverflow;
    };
  }, []);
  useSetAdminChromeHidden(true);

  const warmed = useRef(false);
  // Prefetch the lazy dialogs/drawers the first time a button is hovered or focused.
  const warmDialogs = useCallback((e: { target: EventTarget }) => {
    if (warmed.current || !(e.target instanceof Element) || !e.target.closest("button")) return;
    warmed.current = true;
    preload.picker();
    preload.history();
    preload.help();
    preload.publish();
    preload.settings();
    preload.theme();
    preload.presets();
    preload.starter();
  }, []);

  return (
    <FieldEnvContext.Provider value={env}>
      <div
        className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-surface app-scope"
        onPointerOver={warmDialogs}
        onFocusCapture={warmDialogs}
      >
        {simple ? (
          <SimpleTopBar
            title={title}
            published={published}
            draftExists={draftExists}
            dirty={dirty}
            busy={busy}
            autosaveFailed={autosaveFailed}
            canUndo={history.canUndo}
            canRedo={history.canRedo}
            preview={preview}
            device={device}
            liveUrl={liveUrl}
            onDevice={setDevice}
            onColours={openColours}
            onStarter={showStarter}
            onUndo={undo}
            onRedo={redo}
            onHistory={openHistory}
            onHelp={openHelp}
            onSettings={openSettings}
            onAdvanced={goAdvanced}
            onPublish={askPublish}
            onDiscard={actions.discard}
            onRestorePublished={askRestore}
            onUnpublish={actions.unpublish}
            onTogglePreview={togglePreview}
          />
        ) : (
          <TopBar
            title={title}
            published={published}
            draftExists={draftExists}
            dirty={dirty}
            busy={busy}
            savedAt={savedAt}
            autosaveFailed={autosaveFailed}
            canUndo={history.canUndo}
            canRedo={history.canRedo}
            preview={preview}
            device={device}
            onDevice={setDevice}
            zoom={zoom}
            onZoom={setZoom}
            panel={panel}
            onPanel={setPanel}
            onUndo={undo}
            onRedo={redo}
            onSave={() => actions.save(false)}
            onPublish={actions.publish}
            onUnpublish={actions.unpublish}
            onDiscard={actions.discard}
            onTogglePreview={() => setPreview((p) => !p)}
            extras={
              <>
                {modeSwitch}
                <Button variant="ghost" size="sm" onClick={() => setHelpOpen(true)}>
                  Help
                </Button>
              </>
            }
          />
        )}
        {!preview && !simple && <Breadcrumbs tree={blocks} selectedId={sel.primary} onSelect={(bid) => sel.select(bid)} />}
        {!simple && (
          <div role="tablist" aria-label="Editor panels" className="flex border-b border-border lg:hidden">
            {tabBtn("layers", "Layers")}
            {tabBtn("canvas", "Canvas")}
            {tabBtn("inspector", "Inspector")}
          </div>
        )}
        <div className={cn("grid min-h-0 flex-1", preview ? "lg:grid-cols-1" : simple ? "lg:grid-cols-[300px_minmax(0,1fr)_360px]" : "lg:grid-cols-[280px_minmax(0,1fr)_340px]")}>
          {simple && (
            <aside aria-label="Sections" className={cn("min-h-0 flex-col border-border lg:flex lg:border-r", preview ? "hidden" : mobileTab === "layers" ? "flex" : "hidden")}>
              <SectionsOutline
                blocks={blocks}
                selectedId={sel.primary}
                hidden={flags.hidden}
                errorIds={errorIds}
                ops={ops}
                onSelect={pickSection}
                onAdd={setPickerAt}
                onToggleHidden={flags.toggleHidden}
                onStarter={showStarter}
              />
            </aside>
          )}
          {!simple && (
            <aside aria-label="Layers and blocks" className={cn("min-h-0 flex-col border-border lg:flex lg:border-r", preview ? "hidden" : mobileTab === "layers" ? "flex" : "hidden")}>
              <div role="tablist" aria-label="Left panel" className="flex border-b border-border">
                {leftBtn("layers", "Layers")}
                {leftBtn("add", "Add")}
              </div>
              <div className="min-h-0 flex-1">
                {leftTab === "layers" ? (
                  <LayersPanel tree={blocks} sel={sel} errors={errorCounts} flags={flags} ops={ops} onAdd={() => setLeftTab("add")} onRename={rename} />
                ) : (
                  <AddPanel disabled={disabledTypes} canEditCode={canEditCode} onPickType={pickType} onPickTemplate={pickTemplate} onDesign={() => setDesignerAt({})} />
                )}
              </div>
            </aside>
          )}
          <section aria-label="Canvas" data-tour="canvas" className={cn("min-h-0 min-w-0", preview || mobileTab === "canvas" ? "block" : "hidden lg:block")}>
            <Canvas
              tree={blocks}
              display={display}
              ctx={ctx}
              sel={sel}
              ops={ops}
              errorIds={errorIds}
              lockedIds={flags.locked}
              device={device}
              zoom={zoom}
              preview={preview}
              frameHead={themeStyle}
              onAddAt={setPickerAt}
              onStarter={showStarter}
              onSetProp={setProp}
              onSetProps={setProps}
              onFrameDoc={setFrameDoc}
            />
          </section>
          <aside aria-label={simple ? "Edit panel" : "Inspector"} className={cn("min-h-0 border-border lg:border-l", preview ? "hidden" : mobileTab === "inspector" ? "block" : "hidden lg:block")}>
            {simple ? (
              presetsOpen ? (
                <PresetsPanel
                  saved={savedTheme}
                  onPreview={setTheme}
                  onApplied={(t) => {
                    themeSaved(t);
                    setPresetsOpen(false);
                  }}
                  onClose={() => setPresetsOpen(false)}
                  onAdvanced={() => {
                    setTheme(savedTheme);
                    setPresetsOpen(false);
                    setPanel("theme");
                  }}
                  onToast={onToast}
                />
              ) : (
                <div className="flex h-full min-h-0 flex-col">
                  <div className="min-h-0 flex-1">
                    <SimpleInspector
                      key={selected?.id ?? "none"}
                      block={selected}
                      issues={issues}
                      onProp={setProp}
                      onStyle={setStyle}
                      onProps={setProps}
                      canEditCode={canEditCode}
                      device={device}
                      themeColors={themeColors}
                    />
                  </div>
                  <TipsPanel tips={tips} onJump={jump} />
                </div>
              )
            ) : (
              <Inspector
                key={selected?.id ?? "none"}
                block={selected}
                issues={issues}
                onProp={setProp}
                onStyle={setStyle}
                canEditCode={canEditCode}
                onProps={setProps}
                device={device}
                themeColors={themeColors}
              />
            )}
          </aside>
        </div>
        {simple && !preview && (
          <nav aria-label="Editor sections" className="flex border-t border-border bg-surface lg:hidden">
            {(
              [
                ["Page", "canvas"],
                ["Sections", "layers"],
                ["Style", "inspector"],
              ] as const
            ).map(([label, t]) => (
              <button
                key={t}
                type="button"
                aria-current={mobileTab === t ? "page" : undefined}
                onClick={() => setMobileTab(t)}
                className={cn("flex-1 border-t-2 px-3 py-3.5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring", mobileTab === t ? "border-accent text-text" : "border-transparent text-muted")}
              >
                {label}
              </button>
            ))}
          </nav>
        )}
        <UploadTray uploads={ops.uploads} onDismiss={ops.dismissUpload} />
        <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
          {live}
        </div>
      </div>
      {pickerAt && simple && (
        <AddSectionGallery disabled={disabledTypes} onPick={(t) => ops.addType(t, pickerAt)} onClose={() => setPickerAt(null)} heading={pickerAt.parentId ? "Add inside this section" : "Add a section"} hint={addHint} onDesign={() => setDesignerAt({ spot: pickerAt })} />
      )}
      {pickerAt && !simple && (
        <BlockPicker
          disabled={disabledTypes}
          canEditCode={canEditCode}
          heading={pickerAt.parentId ? "Add a block inside this section" : "Add a block here"}
          onPickType={(t) => ops.addType(t, pickerAt)}
          onPickTemplate={(b, n) => ops.insertTemplate(b, n, pickerAt)}
          onDesign={() => setDesignerAt({ spot: pickerAt })}
          onClose={() => setPickerAt(null)}
        />
      )}
      {designerAt && <SectionDesigner canEditCode={canEditCode} onInsert={(b, n) => ops.insertTemplate(b, n, designerAt.spot)} onClose={() => setDesignerAt(null)} />}
      {panel === "theme" && <ThemePanel initial={theme} onClose={closePanel} onPreview={setTheme} onSaved={themeSaved} onToast={onToast} />}
      {panel === "settings" && <PageSettingsPanel pageId={id} onClose={closePanel} onToast={onToast} aiEnabled={aiEnabled} />}
      {publishOpen && (
        <PublishPanel
          summary={summary}
          hasPublished={published}
          liveUrl={liveUrl}
          tipCount={tips.length}
          problemCount={errorIds.size}
          busy={busy === "publish"}
          onConfirm={() => void confirmPublish()}
          onClose={() => setPublishOpen(false)}
        />
      )}
      {historyOpen && <HistoryDrawer pageId={id} theme={savedTheme} beforeRestore={saveFirst} onToast={onToast} onClose={() => setHistoryOpen(false)} />}
      {helpOpen && (
        <HelpDrawer
          onClose={() => setHelpOpen(false)}
          onTour={() => {
            setHelpOpen(false);
            setMode("simple");
            setTourOpen(true);
          }}
          onStarter={() => {
            setHelpOpen(false);
            setStarterOpen(true);
          }}
        />
      )}
      {tourOpen && <Tour onClose={() => setTourOpen(false)} />}
      {starterOpen && (
        <StarterChooser
          kind={type === "HOME" ? "home" : "page"}
          hasContent={blocks.length > 0}
          theme={savedTheme}
          onUse={useStarter}
          onBlank={() => setStarterOpen(false)}
          onClose={() => setStarterOpen(false)}
        />
      )}
      {confirmRestore && (
        <ConfirmDialog
          title="Go back to the last published version?"
          text="This puts the live version back on your page as a draft. Your current work is kept in History, so you can bring it back."
          confirmLabel="Yes, restore it"
          busy={restoring}
          onConfirm={() => void doRestorePublished()}
          onClose={() => setConfirmRestore(false)}
        />
      )}
      <Toasts toasts={toasts} onDismiss={dismiss} />
    </FieldEnvContext.Provider>

  );
}
