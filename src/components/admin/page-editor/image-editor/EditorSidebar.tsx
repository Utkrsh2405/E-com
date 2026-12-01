"use client";

import { memo } from "react";
import { Button, Checkbox, Select, cn } from "@/components/ui";
import { NumberInput } from "../controls/NumberInput";
import { Slider } from "../controls/Slider";
import { ASPECT_PRESETS, MAX_SIDE, canvasFilterSupported, formatBytes, type Format } from "./pipeline";

export type SidebarProps = {
  aspectKey: string;
  onAspect: (key: string) => void;
  onRotate: (dir: 1 | -1) => void;
  onFlip: (axis: "h" | "v") => void;
  zoom: number;
  onZoom: (z: number) => void;
  outW: number;
  outH: number;
  lock: boolean;
  onLock: (v: boolean) => void;
  onSize: (dim: "w" | "h", v: number) => void;
  format: Format;
  onFormat: (f: Format) => void;
  quality: number;
  onQuality: (q: number) => void;
  brightness: number;
  contrast: number;
  onAdjust: (a: { brightness?: number; contrast?: number }) => void;
  original: { w: number; h: number; bytes: number };
  estimate: { bytes: number | null; busy: boolean; note?: string };
  onReset: () => void;
};

const GLYPH: Record<string, string> = {
  "rotate-left": "M4 5v5h5M4.5 10A8 8 0 1 1 6 17",
  "rotate-right": "M20 5v5h-5M19.5 10A8 8 0 1 0 18 17",
  "flip-h": "M12 3v18M8 7 3 12l5 5V7Zm8 0 5 5-5 5V7Z",
  "flip-v": "M3 12h18M7 8l5-5 5 5H7Zm0 8 5 5 5-5H7Z",
};

function IconButton({ label, icon, onClick }: { label: string; icon: string; onClick: () => void }) {
  return (
    <Button size="sm" variant="secondary" onClick={onClick} aria-label={label} title={label}>
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={GLYPH[icon]} />
      </svg>
    </Button>
  );
}

export const EditorSidebar = memo(function EditorSidebar(p: SidebarProps) {
  const filters = canvasFilterSupported();
  const saved = p.estimate.bytes !== null && p.original.bytes > 0 ? Math.round((1 - p.estimate.bytes / p.original.bytes) * 100) : null;
  return (
    <div className="space-y-4 text-sm">
      <fieldset className="space-y-1.5 border-0 p-0">
        <legend className="p-0 text-[13px] font-medium">Crop ratio</legend>
        <div className="flex flex-wrap gap-1" role="group" aria-label="Crop ratio presets">
          {ASPECT_PRESETS.map((a) => (
            <button
              key={a.key}
              type="button"
              aria-pressed={p.aspectKey === a.key}
              onClick={() => p.onAspect(a.key)}
              className={cn("h-7 rounded-md border px-2 text-xs focus-visible:outline-2 focus-visible:outline-ring", p.aspectKey === a.key ? "border-accent bg-accent-soft font-medium" : "border-border-strong bg-surface hover:bg-surface-muted")}
            >
              {a.label}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Rotate and flip">
        <IconButton label="Rotate 90 degrees left" icon="rotate-left" onClick={() => p.onRotate(-1)} />
        <IconButton label="Rotate 90 degrees right" icon="rotate-right" onClick={() => p.onRotate(1)} />
        <IconButton label="Flip horizontally" icon="flip-h" onClick={() => p.onFlip("h")} />
        <IconButton label="Flip vertically" icon="flip-v" onClick={() => p.onFlip("v")} />
      </div>

      <div className="space-y-2">
        <label htmlFor="ie-zoom" className="block text-xs font-medium text-muted">
          Zoom
        </label>
        <input id="ie-zoom" type="range" min={1} max={4} step={0.1} value={p.zoom} onChange={(e) => p.onZoom(Number(e.target.value))} className="h-2 w-full cursor-pointer accent-[var(--accent)]" aria-valuetext={`${Math.round(p.zoom * 100)} percent`} />
      </div>

      <fieldset className="space-y-2 border-0 p-0">
        <legend className="p-0 text-[13px] font-medium">Output size (px)</legend>
        <div className="grid grid-cols-2 gap-2">
          <NumberInput label="Width" value={p.outW} min={1} max={MAX_SIDE} allowEmpty={false} onChange={(v) => v && p.onSize("w", v)} />
          <NumberInput label="Height" value={p.outH} min={1} max={MAX_SIDE} allowEmpty={false} onChange={(v) => v && p.onSize("h", v)} />
        </div>
        <Checkbox checked={p.lock} onChange={(e) => p.onLock(e.target.checked)} label="Lock aspect ratio" />
      </fieldset>

      <fieldset className="space-y-2 border-0 p-0">
        <legend className="p-0 text-[13px] font-medium">Format</legend>
        <Select aria-label="Output format" value={p.format} onChange={(e) => p.onFormat(e.target.value as Format)} className="h-8 text-[13px]">
          <option value="webp">WebP (recommended)</option>
          <option value="jpeg">JPEG</option>
          <option value="png">PNG (lossless)</option>
        </Select>
        {p.format !== "png" && <Slider label="Quality (%)" value={Math.round(p.quality * 100)} min={30} max={100} step={1} unit="%" allowEmpty={false} onChange={(v) => v && p.onQuality(v / 100)} />}
      </fieldset>

      {filters ? (
        <fieldset className="space-y-2 border-0 p-0">
          <legend className="p-0 text-[13px] font-medium">Adjust</legend>
          <Slider label="Brightness (%)" value={p.brightness} min={50} max={150} step={1} unit="%" allowEmpty={false} onChange={(v) => v && p.onAdjust({ brightness: v })} />
          <Slider label="Contrast (%)" value={p.contrast} min={50} max={150} step={1} unit="%" allowEmpty={false} onChange={(v) => v && p.onAdjust({ contrast: v })} />
        </fieldset>
      ) : (
        <p className="text-xs text-muted">Brightness and contrast need a browser with canvas filter support.</p>
      )}

      <dl className="space-y-1 rounded-lg border border-border bg-surface-muted/50 p-3 text-xs" aria-live="polite">
        <div className="flex justify-between gap-2">
          <dt className="text-muted">Before</dt>
          <dd>
            {p.original.w} x {p.original.h} px, {formatBytes(p.original.bytes)}
          </dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="text-muted">After</dt>
          <dd>
            {p.outW} x {p.outH} px, {p.estimate.busy ? "estimating..." : p.estimate.bytes !== null ? `~${formatBytes(p.estimate.bytes)}` : (p.estimate.note ?? "n/a")}
            {!p.estimate.busy && saved !== null && saved > 0 && <span className="ml-1 text-success">(-{saved}%)</span>}
          </dd>
        </div>
        {p.estimate.bytes !== null && p.estimate.bytes > 10 * 1024 * 1024 && <p className="text-danger">Over the 10MB upload limit: reduce the size or quality.</p>}
      </dl>
      <Button size="sm" variant="ghost" onClick={p.onReset}>
        Reset all changes
      </Button>
    </div>
  );
});
