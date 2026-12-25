/* eslint-disable @next/next/no-img-element -- media hosts are admin-configured */
"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Alert, Button, Input, Select, cn } from "@/components/ui";
import { Ico } from "./icons";
import { DEFAULT_RESIZE, ResizeOptions, type ResizeOpts } from "./image-editor/ResizeOptions";
import { formatBytes, resizeImageFile } from "./image-editor/pipeline";
import { ALLOWED_IMAGE_TYPES, MAX_UPLOAD_BYTES, newId, type MediaPick } from "./util";

type LibItem = {
  id: string;
  url: string;
  altText: string | null;
  mimeType: string;
  width: number | null;
  height: number | null;
  folder: string;
};

type UploadRow = { id: string; name: string; progress: number; status: "processing" | "uploading" | "done" | "error"; error?: string; note?: string };

export type MediaPickerProps = {
  onClose: () => void;
  /** Called with the chosen images; the picker then closes itself via onClose. */
  onSelect: (items: MediaPick[]) => void;
  multiple?: boolean;
  /** multiple only: max number of images that can be selected. */
  maxSelect?: number;
  title?: string;
};

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

/** Pre-check mirroring the server limits (jpeg/png/webp/avif/gif, 10MB). Returns an error message or null. */
export function precheckFile(f: { type: string; size: number }): string | null {
  if (!(ALLOWED_IMAGE_TYPES as readonly string[]).includes(f.type)) return "Unsupported type (jpeg, png, webp, avif, gif only)";
  if (f.size > MAX_UPLOAD_BYTES) return "File exceeds 10MB";
  if (f.size === 0) return "File is empty";
  return null;
}

export function MediaPicker({ onClose, onSelect, multiple = false, maxSelect = 12, title = "Choose image" }: MediaPickerProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState<"upload" | "library">("library");
  const [selected, setSelected] = useState<Map<string, LibItem>>(new Map());
  const [uploaded, setUploaded] = useState<LibItem[]>([]);

  // Focus management: trap Tab inside, ESC closes, restore focus on unmount.
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    panel?.querySelector<HTMLElement>(FOCUSABLE)?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key !== "Tab" || !panel) return;
      const els = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.offsetParent !== null);
      if (!els.length) return;
      const first = els[0];
      const last = els[els.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      } else if (!panel.contains(document.activeElement)) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      document.body.style.overflow = overflow;
      prev?.focus?.();
    };
  }, [onClose]);

  const toggle = useCallback(
    (item: LibItem) => {
      setSelected((cur) => {
        const next = new Map(cur);
        if (!multiple) return new Map([[item.id, item]]);
        if (next.has(item.id)) next.delete(item.id);
        else if (next.size < maxSelect) next.set(item.id, item);
        return next;
      });
    },
    [multiple, maxSelect],
  );

  const confirm = useCallback(
    (items: LibItem[]) => {
      if (!items.length) return;
      onSelect(items.map((i) => ({ url: i.url, alt: i.altText ?? "" })));
      onClose();
    },
    [onSelect, onClose],
  );

  const onUploaded = useCallback(
    (items: LibItem[]) => {
      setUploaded((u) => [...items, ...u]);
      setSelected((cur) => {
        if (!multiple) return new Map([[items[items.length - 1].id, items[items.length - 1]]]);
        const next = new Map(cur);
        for (const i of items) if (next.size < maxSelect) next.set(i.id, i);
        return next;
      });
    },
    [multiple, maxSelect],
  );

  const sel = Array.from(selected.values());

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-6" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="app-scope flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-xl border border-border bg-surface! text-text shadow-xl sm:rounded-xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
          <h2 id={titleId} className="text-base font-semibold">
            {title}
          </h2>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-md p-1.5 text-muted hover:bg-surface-muted hover:text-text">
            <Ico name="x" className="h-5 w-5" />
          </button>
        </div>
        <div role="tablist" aria-label="Image source" className="flex gap-1 border-b border-border px-3 pt-2">
          {(["library", "upload"] as const).map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              id={`${titleId}-${t}-tab`}
              aria-selected={tab === t}
              aria-controls={`${titleId}-${t}`}
              onClick={() => setTab(t)}
              className={cn(
                "-mb-px rounded-t-md border-b-2 px-3 py-2 text-sm font-medium",
                tab === t ? "border-accent text-text" : "border-transparent text-muted hover:text-text",
              )}
            >
              {t === "library" ? "Library" : "Upload"}
            </button>
          ))}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          <div role="tabpanel" id={`${titleId}-upload`} aria-labelledby={`${titleId}-upload-tab`} hidden={tab !== "upload"}>
            <UploadPane onUploaded={onUploaded} goLibrary={() => setTab("library")} />
          </div>
          <div role="tabpanel" id={`${titleId}-library`} aria-labelledby={`${titleId}-library-tab`} hidden={tab !== "library"}>
            <LibraryPane uploaded={uploaded} selected={selected} onToggle={toggle} onPick={(i) => confirm([i])} multiple={multiple} />
          </div>
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-border px-4 py-3">
          <p className="text-sm text-muted" aria-live="polite">
            {sel.length ? `${sel.length} selected${multiple ? ` (max ${maxSelect})` : ""}` : "Nothing selected"}
          </p>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="primary" disabled={!sel.length} onClick={() => confirm(sel)}>
              {multiple ? "Add selected" : "Use image"}
            </Button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/* ---------------- Library ---------------- */

function LibraryPane({
  uploaded,
  selected,
  onToggle,
  onPick,
  multiple,
}: {
  uploaded: LibItem[];
  selected: Map<string, LibItem>;
  onToggle: (i: LibItem) => void;
  onPick: (i: LibItem) => void;
  multiple: boolean;
}) {
  const [q, setQ] = useState("");
  const [dq, setDq] = useState("");
  const [folder, setFolder] = useState("");
  const [folders, setFolders] = useState<string[]>([]);
  const [items, setItems] = useState<LibItem[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const reqRef = useRef(0);

  useEffect(() => {
    const t = setTimeout(() => setDq(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);

  const load = useCallback(async (after: string | null) => {
    const req = ++reqRef.current;
    setLoading(true);
    setError(null);
    try {
      const sp = new URLSearchParams();
      if (folder) sp.set("folder", folder);
      if (dq) sp.set("q", dq);
      if (after) sp.set("cursor", after);
      const res = await fetch(`/api/media/library?${sp}`, { cache: "no-store" });
      if (!res.ok) throw new Error(res.status === 403 ? "You do not have access to the media library." : "Could not load the library.");
      const data = (await res.json()) as { items: LibItem[]; nextCursor: string | null; folders?: string[] };
      if (req !== reqRef.current) return;
      setItems((cur) => (after ? [...cur, ...data.items] : data.items));
      setCursor(data.nextCursor);
      if (data.folders) setFolders(data.folders);
    } catch (e) {
      if (req === reqRef.current) setError(e instanceof Error ? e.message : "Could not load the library.");
    } finally {
      if (req === reqRef.current) setLoading(false);
    }
  }, [folder, dq]);

  useEffect(() => {
    const t = setTimeout(() => void load(null), 0);
    return () => clearTimeout(t);
  }, [load]);

  // Freshly uploaded assets show first (matching the active filter loosely) and are de-duplicated against the fetched pages.
  const fresh = uploaded.filter((u) => (!folder || u.folder === folder) && !items.some((i) => i.id === u.id));
  const all = [...fresh, ...items];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Input type="search" aria-label="Search images" placeholder="Search by alt text or file name" value={q} onChange={(e) => setQ(e.target.value)} className="min-w-0 flex-1" />
        <Select aria-label="Folder" value={folder} onChange={(e) => setFolder(e.target.value)} className="w-40">
          <option value="">All folders</option>
          {folders.map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </Select>
      </div>
      {error && <Alert tone="danger">{error}</Alert>}
      {!error && !loading && !all.length && <p className="py-10 text-center text-sm text-muted">No images found. Use the Upload tab to add some.</p>}
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4" aria-label="Images">
        {all.map((it) => {
          const on = selected.has(it.id);
          return (
            <li key={it.id}>
              <button
                type="button"
                aria-pressed={on}
                aria-label={`${on ? "Deselect" : "Select"} ${it.altText || "image"}`}
                onClick={() => onToggle(it)}
                onDoubleClick={() => !multiple && onPick(it)}
                className={cn(
                  "group relative block aspect-square w-full overflow-hidden rounded-lg border bg-surface-muted",
                  on ? "border-accent ring-2 ring-accent" : "border-border hover:border-muted",
                )}
              >
                <img src={it.url} alt="" loading="lazy" className="h-full w-full object-cover" />
                {on && (
                  <span className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-accent text-accent-foreground">
                    <Ico name="check" className="h-3.5 w-3.5" />
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
      {loading && <p className="text-center text-sm text-muted">Loading...</p>}
      {cursor && !loading && (
        <div className="text-center">
          <Button variant="secondary" onClick={() => void load(cursor)}>
            Load more
          </Button>
        </div>
      )}
    </div>
  );
}

/* ---------------- Upload ---------------- */

function UploadPane({ onUploaded, goLibrary }: { onUploaded: (items: LibItem[]) => void; goLibrary: () => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<UploadRow[]>([]);
  const [over, setOver] = useState(false);
  const [folder, setFolder] = useState("/");
  const [alt, setAlt] = useState("");
  const [resize, setResize] = useState<ResizeOpts>(DEFAULT_RESIZE);
  const aborts = useRef<Set<XMLHttpRequest>>(new Set());

  useEffect(() => {
    const set = aborts.current;
    return () => {
      set.forEach((x) => x.abort());
    };
  }, []);

  const patch = (id: string, p: Partial<UploadRow>) => setRows((r) => r.map((x) => (x.id === id ? { ...x, ...p } : x)));

  const uploadOne = useCallback(
    (file: File, rowId: string) =>
      new Promise<LibItem | null>((resolve) => {
        const xhr = new XMLHttpRequest();
        aborts.current.add(xhr);
        const fd = new FormData();
        fd.append("file", file);
        fd.append("folder", folder || "/");
        if (alt.trim()) fd.append("altText", alt.trim().slice(0, 500));
        xhr.open("POST", "/api/media");
        xhr.upload.onprogress = (e) => {
          if (e.lengthComputable) patch(rowId, { progress: Math.round((e.loaded / e.total) * 100) });
        };
        const fail = (msg: string) => {
          aborts.current.delete(xhr);
          patch(rowId, { status: "error", error: msg });
          resolve(null);
        };
        xhr.onerror = () => fail("Network error");
        xhr.onabort = () => fail("Cancelled");
        xhr.onload = () => {
          aborts.current.delete(xhr);
          let data: { created?: { id: string; url: string }[]; errors?: { error: string }[]; error?: string } = {};
          try {
            data = JSON.parse(xhr.responseText);
          } catch {
            /* non-JSON error body */
          }
          const c = data.created?.[0];
          if (xhr.status >= 200 && xhr.status < 300 && c) {
            patch(rowId, { status: "done", progress: 100 });
            resolve({
              id: c.id,
              url: c.url,
              altText: alt.trim() || null,
              mimeType: file.type,
              width: null,
              height: null,
              folder: folder || "/",
            });
          } else fail(data.errors?.[0]?.error ?? data.error ?? `Upload failed (${xhr.status})`);
        };
        xhr.send(fd);
      }),
    [folder, alt],
  );

  const addFiles = useCallback(
    async (list: FileList | File[]) => {
      const files = Array.from(list);
      if (!files.length) return;
      const queue: { file: File; id: string }[] = [];
      const initial: UploadRow[] = files.map((f) => {
        const id = newId("u");
        // With "resize before upload" on, oversized originals are allowed: the size is checked after optimizing.
        const err = resize.on ? precheckFile({ type: f.type, size: Math.min(f.size, MAX_UPLOAD_BYTES) }) : precheckFile(f);
        if (!err) queue.push({ file: f, id });
        return { id, name: f.name, progress: 0, status: err ? "error" : resize.on ? "processing" : "uploading", error: err ?? undefined };
      });
      setRows((r) => [...initial, ...r]);
      // Small concurrency pool (3) so progress is per-file but the server is not flooded.
      const done: LibItem[] = [];
      let next = 0;
      const worker = async () => {
        while (next < queue.length) {
          const job = queue[next++];
          let file = job.file;
          if (resize.on) {
            try {
              file = await resizeImageFile(job.file, { maxSide: resize.maxSide, format: resize.webp ? "webp" : "keep", quality: resize.quality });
            } catch {
              file = job.file; // decoding failed (e.g. AVIF unsupported): fall back to the original
            }
            if (file.size > MAX_UPLOAD_BYTES) {
              patch(job.id, { status: "error", error: "File exceeds 10MB even after resizing" });
              continue;
            }
            patch(job.id, { status: "uploading", note: file === job.file ? undefined : `${formatBytes(job.file.size)} to ${formatBytes(file.size)}` });
          }
          const res = await uploadOne(file, job.id);
          if (res) done.push(res);
        }
      };
      await Promise.all([worker(), worker(), worker()]);
      if (done.length) onUploaded(done);
    },
    [uploadOne, onUploaded, resize],
  );

  const doneCount = rows.filter((r) => r.status === "done").length;

  return (
    <div className="space-y-4">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          void addFiles(e.dataTransfer.files);
        }}
        className={cn(
          "flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-10 text-center",
          over ? "border-accent bg-accent-soft" : "border-border-strong bg-surface-muted/50",
        )}
      >
        <Ico name="upload" className="h-8 w-8 text-muted" />
        <p className="text-sm text-text">Drag and drop images here</p>
        <Button variant="secondary" onClick={() => inputRef.current?.click()}>
          Choose files
        </Button>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={ALLOWED_IMAGE_TYPES.join(",")}
          className="sr-only"
          tabIndex={-1}
          aria-label="Upload image files"
          onChange={(e) => {
            if (e.target.files) void addFiles(e.target.files);
            e.target.value = "";
          }}
        />
        <p className="text-xs text-muted">JPEG, PNG, WebP, AVIF or GIF, up to 10MB each.</p>
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <label className="block text-[13px] font-medium">
          Folder
          <Input value={folder} onChange={(e) => setFolder(e.target.value)} maxLength={200} className="mt-1" />
        </label>
        <label className="block text-[13px] font-medium">
          Alt text for these uploads (optional)
          <Input value={alt} onChange={(e) => setAlt(e.target.value)} maxLength={500} className="mt-1" />
        </label>
      </div>
      <ResizeOptions value={resize} onChange={setResize} />
      {rows.length > 0 && (
        <ul className="space-y-2" aria-label="Uploads" aria-live="polite">
          {rows.map((r) => (
            <li key={r.id} className="rounded-lg border border-border px-3 py-2 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="min-w-0 truncate">{r.name}</span>
                <span className={cn("shrink-0 text-xs", r.status === "error" ? "text-danger" : r.status === "done" ? "text-success" : "text-muted")}>
                  {r.status === "error" ? r.error : r.status === "done" ? `Uploaded${r.note ? ` (${r.note})` : ""}` : r.status === "processing" ? "Optimizing..." : `${r.progress}%`}
                </span>
              </div>
              {r.status === "uploading" && (
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-muted" role="progressbar" aria-label={`Uploading ${r.name}`} aria-valuenow={r.progress} aria-valuemin={0} aria-valuemax={100}>
                  <div className="h-full bg-accent transition-[width]" style={{ width: `${r.progress}%` }} />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {doneCount > 0 && (
        <p className="text-sm text-muted">
          {doneCount} uploaded and selected.{" "}
          <button type="button" onClick={goLibrary} className="text-accent underline">
            View in library
          </button>
        </p>
      )}
    </div>
  );
}
