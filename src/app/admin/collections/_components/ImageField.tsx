/* eslint-disable @next/next/no-img-element -- media hosts are admin-configured */
"use client";

import { useRef, useState } from "react";
import { MediaLibraryDialog } from "@/components/admin/products/MediaLibraryDialog";
import type { CollectionImage } from "@/lib/collections/rules";
import { Alert, Button, Input } from "@/components/ui";

export function ImageField({
  label, hint, value, onChange, wide,
}: { label: string; hint?: string; value: CollectionImage; onChange: (v: CollectionImage) => void; wide?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [lib, setLib] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  async function upload(f: File) {
    setErr("");
    if (f.size > 10 * 1024 * 1024) return setErr("Image must be under 10MB");
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("file", f);
      fd.append("folder", "/collections");
      fd.append("altText", value?.alt ?? "");
      const r = await fetch("/api/media", { method: "POST", body: fd });
      const j = (await r.json().catch(() => ({}))) as { created?: { id: string; url: string }[]; errors?: { error: string }[]; error?: string };
      if (!r.ok || !j.created?.length) return setErr(j.errors?.[0]?.error ?? j.error ?? "Upload failed");
      onChange({ url: j.created[0].url, alt: value?.alt ?? "", mediaId: j.created[0].id });
    } catch {
      setErr("Upload failed");
    } finally {
      setBusy(false);
      if (file.current) file.current.value = "";
    }
  }

  return (
    <div className="space-y-2">
      <div className="text-sm font-medium">{label}</div>
      {value ? (
        <div className="space-y-2">
          <img src={value.url} alt={value.alt} className={`w-full rounded-lg border border-border object-cover ${wide ? "aspect-[3/1]" : "aspect-square max-w-48"}`} />
          <Input aria-label={`${label} alt text`} placeholder="Alt text (describe the image)" maxLength={300} value={value.alt} onChange={(e) => onChange({ ...value, alt: e.target.value })} />
        </div>
      ) : (
        <div className={`flex items-center justify-center rounded-lg border border-dashed border-border-strong bg-surface-muted/40 text-xs text-muted ${wide ? "aspect-[3/1]" : "aspect-square max-w-48"}`}>No image</div>
      )}
      <div className="flex flex-wrap gap-2">
        <input ref={file} type="file" accept="image/jpeg,image/png,image/webp,image/avif,image/gif" className="sr-only" aria-label={`Upload ${label}`} onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); }} />
        <Button type="button" size="sm" variant="secondary" loading={busy} onClick={() => file.current?.click()}>Upload</Button>
        <Button type="button" size="sm" variant="secondary" onClick={() => setLib(true)}>Media library</Button>
        {value && <Button type="button" size="sm" variant="ghost" className="text-danger" onClick={() => onChange(null)}>Remove</Button>}
      </div>
      {hint && <p className="text-xs text-muted">{hint}</p>}
      {err && <Alert tone="danger">{err}</Alert>}
      {lib && (
        <MediaLibraryDialog
          exclude={new Set()}
          max={1}
          onClose={() => setLib(false)}
          onSelect={(items) => { const m = items[0]; if (m) onChange({ url: m.url, alt: m.alt ?? value?.alt ?? "", mediaId: m.mediaId }); setLib(false); }}
        />
      )}
    </div>
  );
}
