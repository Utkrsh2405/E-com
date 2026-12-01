"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button, Spinner, buttonClasses, cn } from "@/components/ui";
import { Toasts, useToasts } from "@/components/admin/page-editor/Toasts";
import { Ico } from "@/components/admin/page-editor/icons";
import { Icon } from "@/components/admin/icons";
import { EDITABLE_ROOTS, MAX_FILE_BYTES, type SyntaxIssue } from "@/lib/file-editor/constants";
import { api, ApiError } from "./api";
import { CodeSurface, type CodeSurfaceHandle } from "./CodeSurface";
import { ConfirmDialog, ConflictDialog, GoToLineDialog, NewFileDialog } from "./Dialogs";
import { Explorer } from "./Explorer";
import { baseName, dirName, extOf, LANG_LABEL, langOf, storefrontUrl } from "./language";
import { ChangesPanel, HistoryPanel, PanelTabs, ProblemsPanel, type PanelId } from "./Panels";
import { Tabs } from "./Tabs";
import { useLatest } from "./useLatest";
import { useTree } from "./useTree";
import { diffLines, diffStats } from "./diff";

type FileState = {
  path: string;
  content: string;
  saved: string;
  etag: string;
  errors: SyntaxIssue[];
  warnings: string[];
  missing: boolean;
};

type Dialog =
  | { kind: "new"; folder: string }
  | { kind: "goto" }
  | { kind: "close"; path: string }
  | { kind: "delete"; path: string }
  | { kind: "revert"; path: string; id: string }
  | { kind: "conflict"; path: string; disk: string | null; etag: string };

const SESSION_KEY = "file-editor:tabs";
const utf8Len = (s: string) => {
  let n = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 0x80) n += 1;
    else if (c < 0x800) n += 2;
    else if (c >= 0xd800 && c <= 0xdbff) {
      n += 4;
      i++;
    } else n += 3;
  }
  return n;
};

export function FileEditor() {
  const { toasts, push, dismiss } = useToasts();
  const toastErr = useCallback((text: string) => push({ kind: "err", text }), [push]);
  const tree = useTree(toastErr);
  const [files, setFiles] = useState<Record<string, FileState>>({});
  const [order, setOrder] = useState<string[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [panel, setPanel] = useState<PanelId>("changes");
  const [panelOpen, setPanelOpen] = useState(true);
  const [drawer, setDrawer] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [cursor, setCursor] = useState({ line: 1, col: 1 });
  const [fontSize, setFontSize] = useState(13);
  const [wrap, setWrap] = useState(false);
  const [historyKey, setHistoryKey] = useState(0);
  const [formError, setFormError] = useState<string | null>(null);
  const codeRef = useRef<CodeSurfaceHandle>(null);
  const filesRef = useLatest(files);
  const activeRef = useLatest(active);
  const restored = useRef(false);
  const inFlight = useRef(new Set<string>());

  const patch = useCallback((path: string, p: Partial<FileState>) => {
    setFiles((f) => (f[path] ? { ...f, [path]: { ...f[path], ...p } } : f));
  }, []);

  // ---- preferences + session restore (paths only, never content) -----------------------------
  const openFile = useCallback(
    async (path: string, opts?: { quiet?: boolean }) => {
      setDrawer(false);
      if (filesRef.current[path]) {
        setActive(path);
        return;
      }
      setBusy(path);
      try {
        const f = await api.read(path);
        setFiles((cur) => ({
          ...cur,
          [path]: { path, content: f.content, saved: f.content, etag: f.etag, errors: [], warnings: [], missing: false },
        }));
        setOrder((o) => (o.includes(path) ? o : [...o, path]));
        setActive(path);
      } catch (e) {
        if (!opts?.quiet) toastErr(e instanceof Error ? e.message : "Could not open file");
      } finally {
        setBusy(null);
      }
    },
    [toastErr, filesRef],
  );

  useEffect(() => {
    void tree.load("");
    try {
      const fs = Number(localStorage.getItem("file-editor:font"));
      if (fs >= 10 && fs <= 24) setFontSize(fs);
      setWrap(localStorage.getItem("file-editor:wrap") === "1");
    } catch {}
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      const saved = raw ? (JSON.parse(raw) as { paths?: unknown; active?: unknown }) : null;
      const paths = Array.isArray(saved?.paths) ? (saved.paths as unknown[]).filter((p): p is string => typeof p === "string").slice(0, 12) : [];
      void (async () => {
        for (const p of paths) await openFile(p, { quiet: true });
        if (typeof saved?.active === "string" && paths.includes(saved.active)) setActive(saved.active);
        restored.current = true;
      })();
    } catch {
      restored.current = true;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!restored.current) return;
    try {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify({ paths: order, active }));
    } catch {}
  }, [order, active]);

  const setFont = (n: number) => {
    const v = Math.min(24, Math.max(10, n));
    setFontSize(v);
    try {
      localStorage.setItem("file-editor:font", String(v));
    } catch {}
  };
  const toggleWrap = () => {
    setWrap((w) => {
      try {
        localStorage.setItem("file-editor:wrap", w ? "0" : "1");
      } catch {}
      return !w;
    });
  };

  // ---- derived -----------------------------------------------------------------------------
  const cur = active ? files[active] : undefined;
  const dirtySet = useMemo(() => new Set(order.filter((p) => files[p] && files[p].content !== files[p].saved)), [order, files]);
  const isDirty = !!cur && cur.content !== cur.saved;
  const bytes = useMemo(() => (cur ? utf8Len(cur.content) : 0), [cur]);
  const changeCount = useMemo(() => {
    if (!cur || cur.content === cur.saved) return 0;
    const s = diffStats(diffLines(cur.saved, cur.content));
    return s.add + s.del;
  }, [cur]);
  const lineCount = cur ? cur.content.split("\n").length : 1;
  const folders = useMemo(() => {
    const set = new Set<string>(EDITABLE_ROOTS.filter((r) => r.kind === "dir").map((r) => r.path));
    for (const list of Object.values(tree.children)) for (const n of list) if (n.type === "dir") set.add(n.path);
    return [...set].sort();
  }, [tree.children]);

  // ---- actions -----------------------------------------------------------------------------
  const closeNow = useCallback((path: string) => {
    setOrder((o) => {
      const i = o.indexOf(path);
      const next = o.filter((p) => p !== path);
      if (activeRef.current === path) setActive(next[Math.min(i, next.length - 1)] ?? null);
      return next;
    });
    setFiles((f) => {
      const { [path]: _gone, ...rest } = f;
      void _gone;
      return rest;
    });
  }, [activeRef]);

  const closeTab = useCallback(
    (path: string) => {
      const f = filesRef.current[path];
      if (f && f.content !== f.saved) setDialog({ kind: "close", path });
      else closeNow(path);
    },
    [closeNow, filesRef],
  );

  const save = useCallback(
    async (path: string, overwriteEtag?: string) => {
      const f = filesRef.current[path];
      if (!f) return;
      if (!overwriteEtag && f.content === f.saved) {
        setStatus("No changes to save");
        return;
      }
      // Ignore repeated Ctrl+S while a save is in flight: a second request would carry the stale etag and report a false conflict.
      if (inFlight.current.has(path)) return;
      inFlight.current.add(path);
      const sent = f.content;
      setBusy(`save:${path}`);
      setStatus(`Saving ${baseName(path)}…`);
      try {
        const r = await api.write(path, sent, overwriteEtag ?? f.etag);
        patch(path, { saved: sent, etag: r.etag, errors: [], warnings: r.warnings, missing: false });
        setHistoryKey((k) => k + 1);
        setDialog(null);
        setStatus(`Saved ${baseName(path)}`);
        push({ kind: "ok", text: `Saved ${baseName(path)}` });
      } catch (e) {
        setStatus(`Could not save ${baseName(path)}`);
        if (e instanceof ApiError && e.code === "conflict") {
          setDialog({ kind: "conflict", path, disk: null, etag: e.currentEtag ?? "" });
          api
            .read(path)
            .then((d) => setDialog((cd) => (cd?.kind === "conflict" && cd.path === path ? { ...cd, disk: d.content, etag: d.etag } : cd)))
            .catch((er) => {
              toastErr(er instanceof Error ? er.message : "Could not load the on-disk version");
              setDialog(null);
            });
        } else if (e instanceof ApiError && e.code === "invalid_syntax") {
          const issues = e.issues;
          patch(path, { errors: issues, warnings: [] });
          setPanel("problems");
          setPanelOpen(true);
          toastErr(`Not saved: ${issues.length} syntax error${issues.length === 1 ? "" : "s"}. The file on disk is unchanged.`);
          if (issues[0] && activeRef.current === path) codeRef.current?.goTo(issues[0].line, issues[0].col);
        } else if (e instanceof ApiError && e.code === "not_found") {
          patch(path, { missing: true });
          toastErr("This file no longer exists on disk. Create it again or close the tab.");
        } else {
          toastErr(e instanceof Error ? e.message : "Save failed");
        }
      } finally {
        inFlight.current.delete(path);
        setBusy(null);
      }
    },
    [patch, push, toastErr, filesRef, activeRef],
  );

  const reloadFromDisk = useCallback(
    async (path: string) => {
      try {
        const d = await api.read(path);
        patch(path, { content: d.content, saved: d.content, etag: d.etag, errors: [], warnings: [], missing: false });
        setDialog(null);
        setHistoryKey((k) => k + 1);
        setStatus(`Reloaded ${baseName(path)} from disk`);
      } catch (e) {
        toastErr(e instanceof Error ? e.message : "Reload failed");
      }
    },
    [patch, toastErr],
  );

  const createFile = async (path: string, content: string) => {
    setBusy("create");
    setFormError(null);
    try {
      await api.create(path, content);
      setDialog(null);
      const root = EDITABLE_ROOTS.find((r) => path.startsWith(r.path + "/"));
      if (root) {
        let d = dirName(path);
        const chain: string[] = [];
        while (d.length >= root.path.length) {
          chain.push(d);
          d = dirName(d);
        }
        chain.reverse().forEach((p) => tree.toggle(p, true));
      }
      await tree.refresh();
      await openFile(path);
      push({ kind: "ok", text: `Created ${baseName(path)}` });
    } catch (e) {
      setFormError(e instanceof Error ? e.message : "Could not create file");
    } finally {
      setBusy(null);
    }
  };

  const deleteFile = async (path: string) => {
    setBusy("delete");
    try {
      let etag = filesRef.current[path]?.etag;
      if (!etag) etag = (await api.read(path)).etag;
      await api.remove(path, etag);
      setDialog(null);
      closeNow(path);
      await tree.refresh();
      push({ kind: "ok", text: `Deleted ${baseName(path)}. A backup was kept in history.` });
    } catch (e) {
      toastErr(e instanceof Error ? e.message : "Delete failed");
      setDialog(null);
    } finally {
      setBusy(null);
    }
  };

  const revertTo = async (path: string, id: string) => {
    const f = filesRef.current[path];
    if (!f) return;
    setBusy("revert");
    try {
      await api.revert(path, id, f.etag);
      await reloadFromDisk(path);
      setDialog(null);
      push({ kind: "ok", text: "Reverted to the selected backup." });
    } catch (e) {
      setDialog(null);
      toastErr(e instanceof ApiError && e.code === "conflict" ? "File changed on disk since you opened it. Reload it, then revert again." : e instanceof Error ? e.message : "Revert failed");
    } finally {
      setBusy(null);
    }
  };

  // ---- global shortcuts --------------------------------------------------------------------
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      const a = activeRef.current;
      if (mod && k === "s") {
        e.preventDefault();
        if (a) void save(a);
      } else if (mod && k === "g" && a) {
        e.preventDefault();
        setDialog({ kind: "goto" });
      } else if ((mod || e.altKey) && k === "w" && a) {
        // Browsers usually reserve Ctrl+W; Alt+W is the dependable shortcut.
        e.preventDefault();
        closeTab(a);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [save, closeTab, activeRef]);

  useEffect(() => {
    if (dirtySet.size === 0) return;
    const h = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirtySet.size]);

  const saving = busy === `save:${active}`;
  const url = active ? storefrontUrl(active) : "/";
  const overLimit = bytes > MAX_FILE_BYTES;

  return (
    <div>
      <div className="relative flex h-[76dvh] min-h-[34rem] overflow-hidden rounded-xl border border-border bg-surface">
        {drawer && <div className="absolute inset-0 z-20 bg-black/40 lg:hidden" onClick={() => setDrawer(false)} aria-hidden="true" />}
        <aside
          aria-label="File explorer"
          onKeyDown={(e) => e.key === "Escape" && setDrawer(false)}
          className={cn(
            "absolute inset-y-0 left-0 z-30 w-72 max-w-[85%] border-r border-border bg-surface shadow-xl transition-transform lg:static lg:z-auto lg:w-64 lg:max-w-none lg:translate-x-0 lg:shadow-none",
            drawer ? "translate-x-0" : "-translate-x-full",
          )}
        >
          <Explorer
            tree={tree}
            activePath={active}
            dirty={dirtySet}
            onOpen={(p) => void openFile(p)}
            onDelete={(p) => setDialog({ kind: "delete", path: p })}
            onNew={(folder) => {
              setFormError(null);
              setDialog({ kind: "new", folder });
            }}
          />
        </aside>

        <section className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-stretch border-b border-border bg-surface-muted">
            <button
              type="button"
              onClick={() => setDrawer(true)}
              aria-label="Open file explorer"
              aria-expanded={drawer}
              className="border-r border-border px-3 text-muted hover:text-text lg:hidden"
            >
              <Icon name="menu" />
            </button>
            <Tabs paths={order} active={active} dirty={dirtySet} onSelect={setActive} onClose={closeTab} />
          </div>

          {cur ? (
            <>
              <div className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-1.5">
                <span className="min-w-0 flex-1 truncate font-mono text-xs text-muted" title={cur.path}>
                  {cur.path}
                </span>
                <Button size="sm" onClick={() => void save(cur.path)} loading={saving} disabled={!isDirty || cur.missing} title="Save (Ctrl/Cmd+S)">
                  Save
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setDialog({ kind: "goto" })} title="Go to line (Ctrl/Cmd+G)">
                  Go to line
                </Button>
                <div className="flex items-center" role="group" aria-label="Font size">
                  <Button size="sm" variant="ghost" onClick={() => setFont(fontSize - 1)} aria-label="Decrease font size" disabled={fontSize <= 10}>
                    A-
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setFont(fontSize + 1)} aria-label="Increase font size" disabled={fontSize >= 24}>
                    A+
                  </Button>
                </div>
                <Button size="sm" variant={wrap ? "secondary" : "ghost"} onClick={toggleWrap} aria-pressed={wrap}>
                  Wrap
                </Button>
                <a href={url} target="_blank" rel="noopener" className={buttonClasses("secondary", "sm")} title={`Opens ${url} in a new tab. In dev the storefront hot-reloads after you save.`}>
                  Open storefront <Icon name="external" className="h-3.5 w-3.5" />
                  <span className="sr-only">(new tab)</span>
                </a>
                <Button size="sm" variant="ghost" className="text-danger" onClick={() => setDialog({ kind: "delete", path: cur.path })} aria-label={`Delete ${baseName(cur.path)}`}>
                  <Ico name="trash" />
                </Button>
              </div>

              <div id="fe-editor-panel" role="tabpanel" aria-labelledby={`fe-tab-${encodeURIComponent(cur.path)}`} className="min-h-0 flex-1">
                <CodeSurface
                  key={cur.path}
                  ref={codeRef}
                  value={cur.content}
                  onChange={(v) => patch(cur.path, { content: v })}
                  lang={langOf(cur.path)}
                  fontSize={fontSize}
                  wrap={wrap}
                  label={`Editing ${cur.path}`}
                  onCursor={setCursor}
                />
              </div>

              {panelOpen ? (
                <div className="flex h-48 shrink-0 flex-col border-t border-border">
                  <PanelTabs active={panel} onChange={setPanel} onCollapse={() => setPanelOpen(false)} problems={cur.errors.length + cur.warnings.length} changes={changeCount} />
                  <div id="fe-panel-body" role="tabpanel" className="min-h-0 flex-1 overflow-auto">
                    {panel === "changes" && <ChangesPanel saved={cur.saved} content={cur.content} />}
                    {panel === "problems" && <ProblemsPanel errors={cur.errors} warnings={cur.warnings} onJump={(l, c) => codeRef.current?.goTo(l, c)} />}
                    {panel === "history" && (
                      <HistoryPanel
                        key={`${cur.path}:${historyKey}`}
                        path={cur.path}
                        content={cur.content}
                        disabled={busy === "revert" || cur.missing}
                        onRevert={(id) => setDialog({ kind: "revert", path: cur.path, id })}
                      />
                    )}
                  </div>
                </div>
              ) : (
                <div className="border-t border-border px-3 py-1">
                  <Button size="sm" variant="ghost" onClick={() => setPanelOpen(true)}>
                    Show changes, history and problems
                  </Button>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-x-4 gap-y-0.5 border-t border-border bg-surface-muted px-3 py-1 text-xs text-muted">
                <span>
                  Ln {cursor.line}, Col {cursor.col}
                </span>
                <span>{lineCount.toLocaleString()} lines</span>
                <span>{LANG_LABEL[extOf(cur.path)] ?? "Plain text"}</span>
                <span className={cn(overLimit && "font-semibold text-danger")}>
                  {bytes.toLocaleString()} B{overLimit ? ` (over the ${MAX_FILE_BYTES / 1024} KB limit)` : ""}
                </span>
                {isDirty && <span className="font-medium text-warning">Unsaved</span>}
                {cur.missing && <span className="font-medium text-danger">Deleted on disk</span>}
                <span className="ml-auto hidden sm:inline">Dev server hot-reloads the storefront after saving.</span>
              </div>
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center text-sm text-muted">
              {busy && busy !== "create" && busy !== "delete" ? <Spinner /> : null}
              <p className="font-medium text-text">No file open</p>
              <p>Pick a file from the explorer to start editing.</p>
              <Button size="sm" variant="secondary" className="lg:hidden" onClick={() => setDrawer(true)}>
                Browse files
              </Button>
            </div>
          )}
        </section>
      </div>

      <div className="sr-only" role="status" aria-live="polite">
        {status}
      </div>

      {dialog?.kind === "new" && (
        <NewFileDialog
          folders={folders}
          initialFolder={dialog.folder}
          busy={busy === "create"}
          error={formError}
          onCreate={(p, c) => void createFile(p, c)}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === "goto" && (
        <GoToLineDialog
          max={lineCount}
          onClose={() => setDialog(null)}
          onGo={(n) => {
            setDialog(null);
            requestAnimationFrame(() => codeRef.current?.goTo(n));
          }}
        />
      )}
      {dialog?.kind === "close" && (
        <ConfirmDialog
          title="Discard unsaved changes?"
          confirmLabel="Discard and close"
          danger
          onClose={() => setDialog(null)}
          onConfirm={() => {
            closeNow(dialog.path);
            setDialog(null);
          }}
        >
          {baseName(dialog.path)} has changes that were not saved.
        </ConfirmDialog>
      )}
      {dialog?.kind === "delete" && (
        <ConfirmDialog
          title="Delete file?"
          confirmLabel="Delete file"
          danger
          busy={busy === "delete"}
          onClose={() => setDialog(null)}
          onConfirm={() => void deleteFile(dialog.path)}
        >
          <p>
            <span className="font-mono">{dialog.path}</span> will be removed from disk. The last version is kept in the history backups, and the deletion is audited.
          </p>
        </ConfirmDialog>
      )}
      {dialog?.kind === "revert" && (
        <ConfirmDialog
          title="Revert to this backup?"
          confirmLabel="Revert"
          danger
          busy={busy === "revert"}
          onClose={() => setDialog(null)}
          onConfirm={() => void revertTo(dialog.path, dialog.id)}
        >
          <p>
            The file on disk is replaced by the selected backup (the current disk version is backed up first).
            {dirtySet.has(dialog.path) ? " Your unsaved edits in the editor will be discarded." : ""}
          </p>
        </ConfirmDialog>
      )}
      {dialog?.kind === "conflict" && files[dialog.path] && (
        <ConflictDialog
          mine={files[dialog.path].content}
          disk={dialog.disk}
          busy={busy === `save:${dialog.path}`}
          onClose={() => setDialog(null)}
          onReload={() => void reloadFromDisk(dialog.path)}
          onOverwrite={() => void save(dialog.path, dialog.etag)}
        />
      )}

      <Toasts toasts={toasts} onDismiss={dismiss} />
    </div>
  );
}
