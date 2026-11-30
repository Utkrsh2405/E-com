"use client";

import { createContext, useContext, useId, useState, type ReactNode } from "react";
import { MediaPicker } from "@/components/admin/page-editor/MediaPicker";
import { Input, Switch, cn } from "@/components/ui";
import type { DesignDoc, Destination, PanelRef } from "@/lib/site/header-editor";
import { DIcon } from "./icons";

/* ---------- Shared editor context ---------- */
export type UpdateOpts = { step?: boolean };
export type Ctx = {
  doc: DesignDoc;
  /** Mutate a draft copy of the whole document. step:true forces a separate undo step. */
  update: (fn: (d: DesignDoc) => void, opts?: UpdateOpts) => void;
  /** Human validation messages keyed like "header.logo.text" / "headerMenu.0.href". */
  issues: Record<string, string>;
  destinations: Destination[];
  select: (p: PanelRef | null) => void;
  notify: (text: string, undo?: () => void) => void;
  undo: () => void;
};
export const DesignerCtx = createContext<Ctx | null>(null);
export function useDesigner(): Ctx {
  const c = useContext(DesignerCtx);
  if (!c) throw new Error("useDesigner outside provider");
  return c;
}

/* ---------- Layout bits ---------- */
export function PanelShell({ title, description, onBack, children }: { title: string; description?: string; onBack?: () => void; children: ReactNode }) {
  return (
    <div className="space-y-5">
      <div>
        {onBack ? (
          <button type="button" onClick={onBack} className="-ml-1 mb-2 inline-flex items-center gap-1 rounded px-1 py-0.5 text-xs font-medium text-muted hover:text-text focus-visible:outline-2 focus-visible:outline-ring">
            <DIcon name="back" className="h-3.5 w-3.5" /> All parts
          </button>
        ) : null}
        <h2 className="text-base font-semibold tracking-tight">{title}</h2>
        {description ? <p className="mt-1 text-sm text-muted">{description}</p> : null}
      </div>
      {children}
    </div>
  );
}

export function Group({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className="space-y-2">
      <p id={id} className="text-sm font-medium">
        {label}
      </p>
      {children}
      {hint ? <p className="text-xs text-muted">{hint}</p> : null}
    </div>
  );
}

/** Progressive disclosure: everything advanced lives behind one clearly labelled disclosure. */
export function More({ children, label = "More options" }: { children: ReactNode; label?: string }) {
  return (
    <details className="group rounded-lg border border-border">
      <summary className="flex cursor-pointer list-none items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-ring">
        {label}
        <DIcon name="down" className="h-4 w-4 text-muted transition-transform group-open:rotate-180" />
      </summary>
      <div className="space-y-5 border-t border-border p-3">{children}</div>
    </details>
  );
}

export function TextField({
  label, value, onChange, onBlur, placeholder, hint, error, max, multiline, rows = 3, type, inputMode,
}: {
  label: string; value: string; onChange: (v: string) => void; onBlur?: () => void; placeholder?: string; hint?: string; error?: string; max?: number; multiline?: boolean; rows?: number; type?: string; inputMode?: "email" | "tel" | "url" | "text";
}) {
  const id = useId();
  const msg = error ? `${id}-e` : hint ? `${id}-h` : undefined;
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      {multiline ? (
        <textarea
          id={id}
          value={value}
          rows={rows}
          maxLength={max}
          placeholder={placeholder}
          aria-invalid={error ? true : undefined}
          aria-describedby={msg}
          onBlur={onBlur}
          onChange={(e) => onChange(e.target.value)}
          className="w-full rounded-md border border-border bg-surface px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-ring aria-[invalid=true]:border-danger"
        />
      ) : (
        <Input id={id} type={type} inputMode={inputMode} value={value} maxLength={max} placeholder={placeholder} aria-invalid={error ? true : undefined} aria-describedby={msg} onBlur={onBlur} onChange={(e) => onChange(e.target.value)} />
      )}
      {error ? (
        <p id={`${id}-e`} className="text-xs text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-h`} className="text-xs text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function ToggleRow({ label, description, checked, onChange }: { label: string; description?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="rounded-lg border border-border px-3 py-2.5">
      <Switch
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        label={
          <span className="block">
            <span className="block text-sm font-medium">{label}</span>
            {description ? <span className="mt-0.5 block text-xs font-normal text-muted">{description}</span> : null}
          </span>
        }
      />
    </div>
  );
}

/** Plain-language segmented choice (radio group). */
export function Choice<T extends string>({ label, value, onChange, options, hint }: { label: string; value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; hint?: string }) {
  return (
    <Group label={label} hint={hint}>
      <div role="radiogroup" aria-label={label} className="flex rounded-lg border border-border bg-surface-muted p-0.5">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={value === o.value}
            onClick={() => onChange(o.value)}
            className={cn(
              "flex-1 rounded-md px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring",
              value === o.value ? "bg-surface text-text shadow-sm" : "text-muted hover:text-text",
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    </Group>
  );
}

const SWATCHES = ["#ffffff", "#f5f5f4", "#111111", "#0f172a", "#1d4ed8", "#15803d", "#b91c1c", "#a16207"];
const HEX = /^#[0-9a-fA-F]{6}$/;

export function Swatches({ label, value, onChange, error }: { label: string; value: string; onChange: (v: string) => void; error?: string }) {
  const custom = value !== "" && !SWATCHES.includes(value.toLowerCase());
  return (
    <Group label={label}>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-label={`${label}: match my theme`}
          aria-pressed={value === ""}
          title="Match my theme"
          onClick={() => onChange("")}
          className={cn("relative h-8 w-8 overflow-hidden rounded-full border bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring", value === "" ? "border-accent ring-2 ring-accent/40" : "border-border")}
        >
          <span aria-hidden className="absolute inset-0 bg-[linear-gradient(135deg,transparent_46%,var(--color-danger,#b91c1c)_46%,var(--color-danger,#b91c1c)_54%,transparent_54%)]" />
        </button>
        {SWATCHES.map((c) => (
          <button
            key={c}
            type="button"
            aria-label={`${label}: ${c}`}
            aria-pressed={value.toLowerCase() === c}
            onClick={() => onChange(c)}
            style={{ backgroundColor: c }}
            className={cn("h-8 w-8 rounded-full border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring", value.toLowerCase() === c ? "border-accent ring-2 ring-accent/40" : "border-border")}
          />
        ))}
        <label
          className={cn("relative inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-xs font-medium hover:bg-surface-muted focus-within:outline-2 focus-within:outline-ring", custom ? "border-accent ring-2 ring-accent/40" : "border-border")}
        >
          {custom ? <span aria-hidden className="h-3.5 w-3.5 rounded-full border border-border" style={{ backgroundColor: HEX.test(value) ? value : undefined }} /> : null}
          Custom
          <input type="color" aria-label={`${label}: custom colour`} value={HEX.test(value) ? value : "#ffffff"} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
        </label>
      </div>
      {error ? <p className="text-xs text-danger">{error}</p> : null}
    </Group>
  );
}

/** Click-to-upload card backed by the shared media library (which also supports uploading). */
export function ImageDrop({ value, onChange, title, error }: { value: string; onChange: (v: string) => void; title: string; error?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="space-y-2">
      {value ? (
        <div className="flex items-center gap-3 rounded-lg border border-border p-3">
          {/* eslint-disable-next-line @next/next/no-img-element -- admin-configured, validated URL */}
          <img src={value} alt="" className="h-12 max-w-[9rem] rounded bg-neutral-100 object-contain p-1" />
          <div className="ml-auto flex gap-2">
            <button type="button" onClick={() => setOpen(true)} className="rounded-md border border-border px-2.5 py-1.5 text-xs font-medium hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-ring">
              Change
            </button>
            <button type="button" onClick={() => onChange("")} className="rounded-md px-2.5 py-1.5 text-xs font-medium text-danger hover:bg-danger-soft focus-visible:outline-2 focus-visible:outline-ring">
              Remove
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex w-full flex-col items-center gap-1.5 rounded-lg border-2 border-dashed border-border px-4 py-6 text-center transition-colors hover:border-accent hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-ring"
        >
          <DIcon name="upload" className="h-6 w-6 text-muted" />
          <span className="text-sm font-medium">Upload your logo</span>
          <span className="text-xs text-muted">PNG, JPG or WebP. A wide image on a clear background works best.</span>
        </button>
      )}
      {error ? <p className="text-xs text-danger">{error}</p> : null}
      {open ? <MediaPicker title={title} onClose={() => setOpen(false)} onSelect={(items) => items[0] && onChange(items[0].url)} /> : null}
    </div>
  );
}

/** Small round icon button used in toolbars and rows. */
export function IconButton({ label, onClick, disabled, children, className }: { label: string; onClick: () => void; disabled?: boolean; children: ReactNode; className?: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className={cn("inline-flex h-8 w-8 items-center justify-center rounded-md text-muted transition-colors hover:bg-surface-muted hover:text-text focus-visible:outline-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-40", className)}
    >
      {children}
    </button>
  );
}
