/* eslint-disable @next/next/no-img-element -- media hosts are admin-configured */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Button, Card, CardBody, CardHeader, Input, cn } from "@/components/ui";
import { MAX_MEDIA } from "@/lib/products/schema";
import { MediaLibraryDialog } from "./MediaLibraryDialog";
import type { MediaItem } from "./types";

const ALLOWED = ["image/jpeg", "image/png", "image/webp", "image/avif", "image/gif"];
const MAX_BYTES = 10 * 1024 * 1024;

type UploadRow = { id: string; name: string; progress: number; error?: string };

const fmt = (b?: number | null) => (!b ? "" : b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

function uploadOne(file: File, onProgress: (p: number) => void): Promise<{ id: string; url: string }> {
  return new Promise((resolve, reject) => {
    const fd = new FormData();
    fd.append("file", file);
    fd.append("folder", "/products");
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/media");
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    xhr.onerror = () => reject(new Error("Network error"));
    xhr.onload = () => {
      try {
        const j = JSON.parse(xhr.responseText) as { created?: { id: string; url: string }[]; errors?: { error: string }[]; error?: string };
        if (xhr.status >= 200 && xhr.status < 300 && j.created?.[0]) resolve(j.created[0]);
        else reject(new Error(j.errors?.[0]?.error ?? j.error ?? "Upload failed"));
      } catch {
        reject(new Error("Upload failed"));
      }
    };
    xhr.send(fd);
  });
}

export function MediaManager({ media, onChange, canUpload = true }: { media: MediaItem[]; onChange: (m: MediaItem[]) => void; canUpload?: boolean }) {
  const [rows, setRows] = useState<UploadRow[]>([]);
  const [drag, setDrag] = useState(false);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [overIdx, setOverIdx] = useState<number | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [lib, setLib] = useState(false);
  const [notice, setNotice] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const mediaRef = useRef(media);
  mediaRef.current = media;

  const addFiles = useCallback(async (files: File[]) => {
    setNotice("");
    const room = MAX_MEDIA - mediaRef.current.length;
    const list = files.slice(0, Math.max(room, 0));
    if (files.length > list.length) setNotice(`Only ${MAX_MEDIA} images per product; ${files.length - list.length} skipped.`);
    const batch = list.map((f) => ({ f, id: `${f.name}-${Math.random().toString(36).slice(2)}` }));
    setRows((r) => [...r, ...batch.map((b) => ({ id: b.id, name: b.f.name, progress: 0 }))]);
    const added: MediaItem[] = [];
    // 3 concurrent uploads
    let next = 0;
    const worker = async () => {
      while (next < batch.length) {
        const { f, id } = batch[next++];
        const bad = !ALLOWED.includes(f.type) ? "Unsupported type (jpeg, png, webp, avif, gif)" : f.size > MAX_BYTES ? "File exceeds 10MB" : f.size === 0 ? "File is empty" : null;
        if (bad) { setRows((r) => r.map((x) => (x.id === id ? { ...x, error: bad } : x))); continue; }
        try {
          const res = await uploadOne(f, (p) => setRows((r) => r.map((x) => (x.id === id ? { ...x, progress: p } : x))));
          added.push({ mediaId: res.id, url: res.url, alt: "", sizeBytes: f.size });
          setRows((r) => r.filter((x) => x.id !== id));
        } catch (e) {
          setRows((r) => r.map((x) => (x.id === id ? { ...x, error: e instanceof Error ? e.message : "Failed" } : x)));
        }
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    if (added.length) onChange([...mediaRef.current, ...added]);
  }, [onChange]);

  // Paste images from the clipboard anywhere on the page (unless typing in a field).
  useEffect(() => {
    if (!canUpload) return;
    const onPaste = (e: ClipboardEvent) => {
      const files = Array.from(e.clipboardData?.files ?? []).filter((f) => f.type.startsWith("image/"));
      if (!files.length) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA") && !(e.clipboardData?.types ?? []).includes("Files")) return;
      e.preventDefault();
      void addFiles(files);
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, [addFiles, canUpload]);

  const move = (from: number, to: number) => {
    if (from === to || to < 0 || to >= media.length) return;
    const n = [...media];
    n.splice(to, 0, n.splice(from, 1)[0]);
    onChange(n);
  };
  const remove = (ids: Set<string>) => {
    onChange(media.filter((m) => !ids.has(m.mediaId)));
    setPicked(new Set());
  };
  const setAlt = (id: string, alt: string) => onChange(media.map((m) => (m.mediaId === id ? { ...m, alt } : m)));
  const togglePick = (id: string) => setPicked((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const totalSize = media.reduce((n, m) => n + (m.sizeBytes ?? 0), 0);

  return (
    <Card>
      <CardHeader
        title="Media"
        description={`${media.length}/${MAX_MEDIA} images${totalSize ? ` - ${fmt(totalSize)}` : ""}. The first image is the primary image.`}
        actions={
          <div className="flex gap-2">
            {picked.size > 0 && (
              <Button type="button" size="sm" variant="danger" onClick={() => remove(picked)}>Remove {picked.size}</Button>
            )}
            <Button type="button" size="sm" variant="secondary" onClick={() => setLib(true)}>Library</Button>
          </div>
        }
      />
      <CardBody className="space-y-4">
        {canUpload && (
          <div
            onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setDrag(true); } }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); void addFiles(Array.from(e.dataTransfer.files)); }}
            className={cn("rounded-xl border-2 border-dashed px-4 py-6 text-center transition-colors", drag ? "border-accent bg-accent/5" : "border-border-strong")}
          >
            <p className="text-sm text-text">Drag and drop images here, paste from clipboard, or</p>
            <Button type="button" variant="secondary" size="sm" className="mt-2" onClick={() => input.current?.click()}>Upload images</Button>
            <input ref={input} type="file" accept={ALLOWED.join(",")} multiple hidden onChange={(e) => { void addFiles(Array.from(e.target.files ?? [])); e.target.value = ""; }} />
            <p className="mt-2 text-xs text-muted">JPEG, PNG, WebP, AVIF or GIF - up to 10 MB each. Square images, at least 1000 px, look best.</p>
          </div>
        )}
        {notice && <Alert tone="warning">{notice}</Alert>}
        {rows.length > 0 && (
          <ul className="space-y-2" aria-live="polite">
            {rows.map((r) => (
              <li key={r.id} className="text-xs">
                <div className="flex justify-between"><span className="truncate">{r.name}</span><span className={r.error ? "text-danger" : "text-muted"}>{r.error ?? `${r.progress}%`}</span></div>
                {!r.error && <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-muted"><div className="h-full bg-accent transition-all" style={{ width: `${r.progress}%` }} /></div>}
                {r.error && <button type="button" className="text-muted underline" onClick={() => setRows((x) => x.filter((y) => y.id !== r.id))}>Dismiss</button>}
              </li>
            ))}
          </ul>
        )}
        {media.length === 0 ? (
          <p className="text-center text-sm text-muted">No images yet. Products with images convert better.</p>
        ) : (
          <>
            <div className="flex items-center gap-3 text-xs text-muted">
              <label className="inline-flex items-center gap-1.5">
                <input type="checkbox" className="accent-[var(--accent)]" checked={picked.size === media.length} onChange={(e) => setPicked(e.target.checked ? new Set(media.map((m) => m.mediaId)) : new Set())} />
                Select all
              </label>
              <span>Drag to reorder, or use the arrow buttons.</span>
            </div>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {media.map((m, i) => (
                <li
                  key={m.mediaId}
                  draggable
                  onDragStart={() => setDragIdx(i)}
                  onDragOver={(e) => { if (dragIdx !== null) { e.preventDefault(); setOverIdx(i); } }}
                  onDragEnd={() => { setDragIdx(null); setOverIdx(null); }}
                  onDrop={(e) => { if (dragIdx !== null) { e.preventDefault(); move(dragIdx, i); } setDragIdx(null); setOverIdx(null); }}
                  className={cn("group rounded-lg border bg-surface p-1.5", overIdx === i && dragIdx !== i ? "border-accent" : "border-border", dragIdx === i && "opacity-50", i === 0 && "col-span-2 row-span-2 sm:col-span-2")}
                >
                  <div className="relative aspect-square overflow-hidden rounded-md bg-surface-muted">
                    <img src={m.url} alt={m.alt} loading="lazy" className="h-full w-full object-cover" draggable={false} />
                    {i === 0 && <span className="absolute left-1.5 top-1.5 rounded bg-accent px-1.5 py-0.5 text-[10px] font-medium text-accent-foreground">Primary</span>}
                    <input type="checkbox" aria-label={`Select image ${i + 1}`} checked={picked.has(m.mediaId)} onChange={() => togglePick(m.mediaId)} className="absolute right-1.5 top-1.5 h-4 w-4 accent-[var(--accent)]" />
                    <div className="absolute inset-x-0 bottom-0 flex justify-between bg-black/50 px-1 py-0.5 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
                      <button type="button" aria-label="Move earlier" disabled={i === 0} onClick={() => move(i, i - 1)} className="px-1.5 text-white disabled:opacity-30">&larr;</button>
                      {i !== 0 && <button type="button" onClick={() => move(i, 0)} className="text-[10px] text-white underline">Make primary</button>}
                      <button type="button" aria-label="Move later" disabled={i === media.length - 1} onClick={() => move(i, i + 1)} className="px-1.5 text-white disabled:opacity-30">&rarr;</button>
                    </div>
                  </div>
                  <Input aria-label={`Alt text, image ${i + 1}`} placeholder="Alt text" maxLength={500} value={m.alt} onChange={(e) => setAlt(m.mediaId, e.target.value)} className="mt-1.5 h-8 text-xs" />
                  <p className="mt-1 truncate text-[11px] text-muted">{[m.width && `${m.width}px`, fmt(m.sizeBytes)].filter(Boolean).join(" - ") || " "}</p>
                </li>
              ))}
            </ul>
          </>
        )}
      </CardBody>
      {lib && (
        <MediaLibraryDialog
          onClose={() => setLib(false)}
          exclude={new Set(media.map((m) => m.mediaId))}
          max={MAX_MEDIA - media.length}
          onSelect={(items) => onChange([...media, ...items])}
        />
      )}
    </Card>
  );
}
