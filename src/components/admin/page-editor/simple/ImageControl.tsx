/* eslint-disable @next/next/no-img-element -- media hosts are admin-configured */
"use client";

import { memo, useId, useRef, useState } from "react";
import { isSafeUrl } from "@/components/blocks/safe";
import { Input, Spinner, cn } from "@/components/ui";
import { altFromFilename, precheckImage, uploadImage } from "../dnd/upload";
import { FieldShell } from "../fields/FieldShell";
import type { FieldProps } from "../fields/env";
import { Ico } from "../icons";
import { ImageEditorDialog } from "../ImageEditorDialog";
import { MediaPicker } from "../MediaPicker";
import { isObj, type MediaPick } from "../util";

type Img = { url: string; alt: string };
const asImg = (v: unknown): Img => (isObj(v) ? { url: String(v.url ?? ""), alt: String(v.alt ?? "") } : { url: "", alt: "" });

const btn = "inline-flex h-9 items-center rounded-lg border border-border-strong bg-surface px-3 text-[13px] font-medium text-text hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

/** Big drop target / thumbnail card: choose, drop, change, edit, remove, plus a one-line picture description. */
export const SimpleImageField = memo(function SimpleImageField({ spec, value, onChange }: FieldProps) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const altId = useId();
  const hintId = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const img = asImg(value);
  const usable = !!img.url && isSafeUrl(img.url);
  const hasAlt = !!img.alt.trim();

  const upload = async (file: File | undefined) => {
    if (!file) return;
    const bad = precheckImage(file);
    if (bad) return setErr(bad);
    setErr(null);
    setBusy(0);
    const r = await uploadImage(file, (p) => setBusy(p));
    setBusy(null);
    if (r.ok) onChange({ url: r.url, alt: img.alt || altFromFilename(file.name) });
    else setErr("That picture could not be uploaded. Please try another one.");
  };

  return (
    <FieldShell label={spec.label} help={spec.help} as="fieldset">
      <div className="space-y-3">
        {usable ? (
          <div className="overflow-hidden rounded-xl border border-border bg-surface-muted/40">
            <div className="flex h-44 items-center justify-center bg-[repeating-conic-gradient(#0000000d_0%_25%,transparent_0%_50%)] bg-[length:16px_16px]">
              <img src={img.url} alt="" className="h-full w-full object-contain" />
            </div>
            <div className="flex flex-wrap gap-2 border-t border-border p-2.5">
              <button type="button" className={btn} onClick={() => setOpen(true)}>
                Change
              </button>
              <button type="button" className={btn} onClick={() => setEditing(true)}>
                Edit picture
              </button>
              <button type="button" className={cn(btn, "ml-auto text-danger")} onClick={() => onChange({ url: "", alt: "" })}>
                Remove
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setOpen(true)}
            onDragOver={(e) => {
              e.preventDefault();
              setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setOver(false);
              void upload(e.dataTransfer.files[0]);
            }}
            className={cn(
              "flex h-40 w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none",
              over ? "border-accent bg-accent-soft" : "border-border-strong bg-surface-muted/40 hover:bg-surface-muted",
            )}
          >
            {busy !== null ? <Spinner /> : <Ico name="upload" className="h-6 w-6 text-muted" />}
            <span className="text-sm font-medium text-text">{busy !== null ? `Uploading... ${busy}%` : "Drop a picture here or click to choose"}</span>
            <span className="text-[13px] text-muted">JPG, PNG, WebP or GIF</span>
          </button>
        )}
        <input ref={fileRef} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => void upload(e.target.files?.[0])} />
        {err && (
          <p role="alert" className="text-[13px] text-danger">
            {err}
          </p>
        )}
        {usable && (
          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label htmlFor={altId} className="text-[13px] font-medium text-text">
                Describe the picture
              </label>
              <span aria-live="polite" className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium", hasAlt ? "bg-success-soft text-success" : "bg-warning-soft text-warning")}>
                {hasAlt && <Ico name="check" className="h-3 w-3" />}
                {hasAlt ? "Looks good" : "Add a description"}
              </span>
            </div>
            <Input id={altId} aria-describedby={hintId} value={img.alt} maxLength={200} placeholder="e.g. A red cotton shirt on a hanger" onChange={(e) => onChange({ ...img, alt: e.target.value })} className="h-11 text-base" />
            <p id={hintId} className="mt-1 text-xs text-muted">
              One short sentence. It helps blind visitors and shows up in Google.
            </p>
          </div>
        )}
      </div>
      {open && (
        <MediaPicker
          title="Choose a picture"
          onClose={() => setOpen(false)}
          onSelect={(items: MediaPick[]) => {
            const p = items[0];
            if (p) onChange({ url: p.url, alt: p.alt || img.alt });
          }}
        />
      )}
      {editing && usable && <ImageEditorDialog src={img.url} alt={img.alt} onClose={() => setEditing(false)} onUploaded={(r) => onChange({ url: r.url, alt: img.alt })} />}
    </FieldShell>
  );
});
