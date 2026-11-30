/* eslint-disable @next/next/no-img-element -- media hosts are admin-configured */
"use client";

import { memo, useId, useState } from "react";
import { MAX_IMAGES } from "@/components/blocks/registry";
import { isSafeUrl } from "@/components/blocks/safe";
import { Button, Checkbox, Input, cn } from "@/components/ui";
import { Ico } from "../icons";
import { ImageEditorDialog } from "../ImageEditorDialog";
import { MediaPicker } from "../MediaPicker";
import { indicatorClass, useSortable } from "../sortable";
import { isObj, reorder, type MediaPick } from "../util";
import { FieldShell } from "./FieldShell";
import type { FieldProps } from "./env";

type Img = { url: string; alt: string };
type ListImg = { url: string; alt: string; caption: string; href: string };

const asImg = (v: unknown): Img => (isObj(v) ? { url: String(v.url ?? ""), alt: String(v.alt ?? "") } : { url: "", alt: "" });

export const ImageField = memo(function ImageField({ spec, value, onChange }: FieldProps) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [dims, setDims] = useState<{ url: string; w: number; h: number } | null>(null);
  const [decorative, setDecorative] = useState(false);
  const urlId = useId();
  const altId = useId();
  const img = asImg(value);
  const urlErr = img.url && !isSafeUrl(img.url) ? "Use an https:// URL or a /path" : null;
  const usable = !!img.url && !urlErr;
  const needsAlt = usable && !decorative && img.alt.trim() === "";
  return (
    <FieldShell label={spec.label} help={spec.help} as="fieldset">
      <div className="space-y-2.5 rounded-lg border border-border bg-surface-muted/40 p-2">
        <div className="flex items-start gap-3">
          <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-surface">
            {usable ? <img src={img.url} alt="" onLoad={(e) => setDims({ url: img.url, w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })} className="h-full w-full object-cover" /> : <Ico name="image" className="h-6 w-6 text-muted" />}
          </div>
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap gap-1.5">
              <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>
                {img.url ? "Replace" : "Choose image"}
              </Button>
              {usable && (
                <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>
                  Edit
                </Button>
              )}
              {img.url && (
                <Button size="sm" variant="ghost" className="text-danger" onClick={() => onChange({ url: "", alt: "" })}>
                  Remove
                </Button>
              )}
            </div>
            {usable && (
              <p className="text-xs text-muted" aria-live="polite">
                {dims?.url === img.url ? `${dims.w} x ${dims.h} px` : "Loading size..."}
                {img.url.startsWith("/") ? "" : " (external)"}
              </p>
            )}
          </div>
        </div>
        <div>
          <label htmlFor={altId} className="mb-1 block text-xs font-medium text-muted">
            Alt text
          </label>
          <Input id={altId} value={img.alt} maxLength={200} disabled={decorative} placeholder={decorative ? "Decorative image (no alt text)" : "Describe the image"} onChange={(e) => onChange({ ...img, alt: e.target.value })} className="h-9" />
          <div className="mt-1.5">
            <Checkbox
              checked={decorative}
              onChange={(e) => {
                setDecorative(e.target.checked);
                if (e.target.checked && img.alt) onChange({ ...img, alt: "" });
              }}
              label="Decorative image (skip alt text)"
            />
          </div>
          {needsAlt && <p className="mt-1 text-xs text-warning">Add alt text for accessibility, or mark the image as decorative.</p>}
        </div>
        <div>
          <label htmlFor={urlId} className="mb-1 block text-xs font-medium text-muted">
            Image URL
          </label>
          <Input id={urlId} value={img.url} maxLength={2048} placeholder="https://... or /uploads/..." aria-invalid={urlErr ? true : undefined} onChange={(e) => onChange({ ...img, url: e.target.value })} className="h-9" />
          {urlErr && (
            <p role="alert" className="mt-1 text-xs text-danger">
              {urlErr}
            </p>
          )}
        </div>
      </div>
      {open && (
        <MediaPicker
          title={spec.label}
          onClose={() => setOpen(false)}
          onSelect={(items: MediaPick[]) => {
            const p = items[0];
            if (p) onChange({ url: p.url, alt: decorative ? "" : p.alt || img.alt });
          }}
        />
      )}
      {editing && usable && <ImageEditorDialog src={img.url} alt={img.alt} onClose={() => setEditing(false)} onUploaded={(r) => onChange({ url: r.url, alt: img.alt })} />}
    </FieldShell>
  );
});

export const ImageListField = memo(function ImageListField({ spec, value, onChange }: FieldProps) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const max = spec.maxItems ?? MAX_IMAGES;
  const list: ListImg[] = Array.isArray(value)
    ? (value as unknown[]).map((v) => {
        const o = isObj(v) ? v : {};
        return { url: String(o.url ?? ""), alt: String(o.alt ?? ""), caption: String(o.caption ?? ""), href: String(o.href ?? "") };
      })
    : [];
  const move = (from: number, to: number) => {
    onChange(reorder(list, from, to));
    setActive(to);
  };
  const sort = useSortable(move, true);
  const cur = list[Math.min(active, list.length - 1)];
  const idx = Math.min(active, list.length - 1);
  const set = (p: Partial<ListImg>) => onChange(list.map((x, i) => (i === idx ? { ...x, ...p } : x)));
  const hrefErr = cur?.href && !isSafeUrl(cur.href) ? "Use an https:// URL or a /path" : null;

  return (
    <FieldShell label={`${spec.label} (${list.length}/${max})`} help={spec.help} as="fieldset">
      <div className="space-y-3 rounded-lg border border-border bg-surface-muted/40 p-2">
        <ul className="grid grid-cols-3 gap-2" aria-label={spec.label}>
          {list.map((im, i) => (
            <li
              key={`${i}-${im.url}`}
              {...sort.itemProps(i)}
              className={cn("relative aspect-square rounded-md", indicatorClass(sort.indicator(i), true), sort.dragging === i && "opacity-40")}
            >
              <button
                type="button"
                onClick={() => setActive(i)}
                aria-label={`Edit image ${i + 1}${im.alt ? `: ${im.alt}` : ""}`}
                aria-pressed={i === idx}
                className={cn("block h-full w-full overflow-hidden rounded-md border bg-surface", i === idx ? "border-accent ring-2 ring-accent" : "border-border")}
              >
                {im.url && isSafeUrl(im.url) ? <img src={im.url} alt="" className="h-full w-full object-cover" /> : <Ico name="image" className="mx-auto h-5 w-5 text-muted" />}
              </button>
              <span
                {...sort.handleProps(i)}
                aria-hidden="true"
                title="Drag to reorder"
                className="absolute left-1 top-1 flex h-5 w-5 cursor-grab items-center justify-center rounded bg-black/55 text-white active:cursor-grabbing"
              >
                <Ico name="grip" className="h-3.5 w-3.5" />
              </span>
            </li>
          ))}
          {list.length < max && (
            <li>
              <button
                type="button"
                onClick={() => setOpen(true)}
                className="flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-md border-2 border-dashed border-border-strong text-xs text-muted hover:border-accent hover:text-text"
              >
                <Ico name="plus" className="h-5 w-5" />
                Add images
              </button>
            </li>
          )}
        </ul>
        {cur && (
          <div className="space-y-2 border-t border-border pt-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-muted">Image {idx + 1}</span>
              <div className="flex gap-1">
                <IconBtn label="Move earlier" icon="up" disabled={idx === 0} onClick={() => move(idx, idx - 1)} />
                <IconBtn label="Move later" icon="down" disabled={idx === list.length - 1} onClick={() => move(idx, idx + 1)} />
                <IconBtn
                  label="Remove image"
                  icon="trash"
                  danger
                  onClick={() => {
                    onChange(list.filter((_, i) => i !== idx));
                    setActive(Math.max(0, idx - 1));
                  }}
                />
              </div>
            </div>
            <MiniInput label="Alt text" value={cur.alt} max={200} onChange={(v) => set({ alt: v })} />
            <MiniInput label="Caption" value={cur.caption} max={200} onChange={(v) => set({ caption: v })} />
            <MiniInput label="Link (optional)" value={cur.href} max={2048} error={hrefErr} placeholder="https://... or /path" onChange={(v) => set({ href: v })} />
          </div>
        )}
      </div>
      {open && (
        <MediaPicker
          multiple
          maxSelect={max - list.length}
          title={`Add to ${spec.label}`}
          onClose={() => setOpen(false)}
          onSelect={(items) => {
            const add = items.slice(0, max - list.length).map((p) => ({ url: p.url, alt: p.alt, caption: "", href: "" }));
            onChange([...list, ...add]);
            setActive(list.length);
          }}
        />
      )}
    </FieldShell>
  );
});

export function IconBtn({ label, icon, onClick, disabled, danger }: { label: string; icon: string; onClick: () => void; disabled?: boolean; danger?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "inline-flex h-7 w-7 items-center justify-center rounded-md text-muted hover:bg-surface-muted hover:text-text focus-visible:outline-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-35",
        danger && "hover:text-danger",
      )}
    >
      <Ico name={icon} />
    </button>
  );
}

function MiniInput({ label, value, max, onChange, error, placeholder }: { label: string; value: string; max: number; onChange: (v: string) => void; error?: string | null; placeholder?: string }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-xs font-medium text-muted">
        {label}
      </label>
      <Input id={id} value={value} maxLength={max} placeholder={placeholder} aria-invalid={error ? true : undefined} onChange={(e) => onChange(e.target.value)} className="h-9" />
      {error && (
        <p role="alert" className="mt-1 text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
