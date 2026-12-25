"use client";

import { Checkbox, Select } from "@/components/ui";
import { Slider } from "../controls/Slider";

export type ResizeOpts = { on: boolean; maxSide: number; webp: boolean; quality: number };
export const DEFAULT_RESIZE: ResizeOpts = { on: false, maxSide: 1600, webp: true, quality: 0.82 };
const SIDES = [800, 1200, 1600, 2400, 0];

/** Optional "resize before upload" settings shown in the media upload step. Off by default (original behavior). */
export function ResizeOptions({ value, onChange }: { value: ResizeOpts; onChange: (v: ResizeOpts) => void }) {
  return (
    <fieldset className="space-y-3 rounded-lg border border-border p-3">
      <legend className="px-1 text-[13px] font-medium">Optimize</legend>
      <Checkbox checked={value.on} onChange={(e) => onChange({ ...value, on: e.target.checked })} label="Resize before upload" />
      {value.on && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block text-xs font-medium text-muted">
            Max width or height
            <Select value={String(value.maxSide)} onChange={(e) => onChange({ ...value, maxSide: Number(e.target.value) })} className="mt-1 h-8 text-[13px]">
              {SIDES.map((s) => (
                <option key={s} value={s}>
                  {s === 0 ? "Original size" : `${s}px`}
                </option>
              ))}
            </Select>
          </label>
          <div className="space-y-2">
            <Checkbox checked={value.webp} onChange={(e) => onChange({ ...value, webp: e.target.checked })} label="Convert to WebP" />
          </div>
          <Slider className="sm:col-span-2" label="Quality (%)" value={Math.round(value.quality * 100)} min={40} max={100} unit="%" onChange={(v) => v && onChange({ ...value, quality: v / 100 })} />
          <p className="text-xs text-muted sm:col-span-2">Images are never enlarged. GIFs are uploaded unchanged so animation is kept.</p>
        </div>
      )}
    </fieldset>
  );
}
