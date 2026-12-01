"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, Badge, EmptyState, Input, cn } from "@/components/ui";

type Asset = {
  id: string;
  url: string;
  altText: string | null;
  folder: string;
  mimeType: string;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  usedBy: number;
};
type Props = { assets: Asset[]; folders: { folder: string; count: number }[]; activeFolder: string | null };

export function MediaManager({ assets, folders, activeFolder }: Props) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [folder, setFolder] = useState(activeFolder ?? "/");
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function upload(files: FileList | File[]) {
    const list = Array.from(files);
    if (!list.length) return;
    setBusy(true);
    setMsg(null);
    const fd = new FormData();
    fd.set("folder", folder);
    list.forEach((f) => fd.append("file", f));
    try {
      const res = await fetch("/api/media", { method: "POST", body: fd });
      const json = await res.json().catch(() => ({}));
      const errs: { name: string; error: string }[] = json.errors ?? [];
      if (errs.length) setMsg(errs.map((e) => `${e.name}: ${e.error}`).join("; "));
      else if (!res.ok) setMsg(json.error ?? "Upload failed");
      router.refresh();
    } catch {
      setMsg("Network error");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  async function saveAlt(id: string, altText: string) {
    const res = await fetch(`/api/media/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ altText }),
    });
    setMsg(res.ok ? "Alt text saved" : "Failed to save alt text");
    router.refresh();
  }

  async function remove(a: Asset) {
    let force = false;
    if (a.usedBy > 0) {
      if (!confirm(`This image is used by ${a.usedBy} product(s). Deleting removes it from them. Delete anyway?`)) return;
      force = true;
    } else if (!confirm("Delete this image permanently?")) return;
    const res = await fetch(`/api/media/${a.id}${force ? "?force=1" : ""}`, { method: "DELETE" });
    if (!res.ok) setMsg((await res.json().catch(() => ({}))).error ?? "Delete failed");
    router.refresh();
  }


  const chip = (active: boolean) =>
    cn(
      "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium transition-colors",
      "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
      active
        ? "border-accent bg-accent-soft text-accent"
        : "border-border bg-surface text-muted hover:border-border-strong hover:text-text",
    );
  const isError = msg !== null && !/saved/i.test(msg);

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <div className="max-w-xs space-y-1.5">
          <label htmlFor="media-folder" className="block text-[13px] font-medium text-text">Upload to folder</label>
          <Input id="media-folder" value={folder} onChange={(e) => setFolder(e.target.value)} placeholder="/products" />
        </div>
        <div
          role="button"
          tabIndex={0}
          aria-label="Upload images: drag and drop or press Enter to browse"
          aria-busy={busy}
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            void upload(e.dataTransfer.files);
          }}
          onClick={() => input.current?.click()}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              input.current?.click();
            }
          }}
          className={cn(
            "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
            drag ? "border-accent bg-accent-soft" : "border-border-strong bg-surface hover:border-accent hover:bg-surface-muted",
            busy && "pointer-events-none opacity-70",
          )}
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-surface-muted text-muted">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 16V4m0 0L7 9m5-5 5 5" />
              <path d="M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
            </svg>
          </span>
          <p className="text-sm font-medium text-text">
            {busy ? "Uploading..." : <>Drag and drop images here, or <span className="text-accent">click to browse</span></>}
          </p>
          <p className="text-[13px] text-muted">JPEG, PNG, WebP, AVIF or GIF, max 10MB each</p>
          <input
            ref={input}
            type="file"
            multiple
            hidden
            accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
            onChange={(e) => e.target.files && void upload(e.target.files)}
          />
        </div>
        {msg && (
          <div role="status">
            <Alert tone={isError ? "danger" : "success"}>{msg}</Alert>
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by folder">
        <button onClick={() => router.push("/admin/media")} aria-pressed={!activeFolder} className={chip(!activeFolder)}>
          All
        </button>
        {folders.map((f) => (
          <button
            key={f.folder}
            onClick={() => router.push(`/admin/media?folder=${encodeURIComponent(f.folder)}`)}
            aria-pressed={activeFolder === f.folder}
            className={chip(activeFolder === f.folder)}
          >
            {f.folder}
            <span className="text-xs tabular-nums opacity-70">{f.count}</span>
          </button>
        ))}
      </div>

      {assets.length === 0 ? (
        <EmptyState title="No media yet" description="Upload images above to build your library." />
      ) : (
        <ul className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
          {assets.map((a) => (
            <li key={a.id} className="group overflow-hidden rounded-xl border border-border bg-surface">
              <div className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={a.url} alt={a.altText ?? ""} className="aspect-square w-full bg-surface-muted object-cover" loading="lazy" />
                <button
                  onClick={() => void remove(a)}
                  aria-label="Delete image"
                  className={cn(
                    "absolute right-2 top-2 inline-flex h-8 items-center rounded-md bg-surface/95 px-2.5 text-xs font-medium text-danger shadow-sm ring-1 ring-border transition-opacity",
                    "opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100",
                    "hover:bg-danger-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                  )}
                >
                  Delete
                </button>
              </div>
              <div className="space-y-2 p-3">
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                  <span className="truncate">{a.folder}</span>
                  <span>{(a.sizeBytes / 1024).toFixed(0)} KB</span>
                  {a.width && a.height ? <span>{a.width}x{a.height}</span> : null}
                  {a.usedBy > 0 && <Badge tone="info">used by {a.usedBy}</Badge>}
                </p>
                <Input
                  defaultValue={a.altText ?? ""}
                  placeholder="Alt text"
                  aria-label="Alt text"
                  onBlur={(e) => {
                    if (e.target.value !== (a.altText ?? "")) void saveAlt(a.id, e.target.value);
                  }}
                  className="h-9 text-[13px]"
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
