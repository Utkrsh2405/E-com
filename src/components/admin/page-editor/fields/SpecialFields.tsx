"use client";

import { memo, useId } from "react";
import { FeatureIconSvg } from "@/components/blocks/icons";
import { isVideoFileUrl } from "@/components/blocks/new-blocks";
import { Input, cn } from "@/components/ui";
import { NumberInput } from "../controls/NumberInput";
import { Segmented } from "../controls/Segmented";
import { FieldShell } from "./FieldShell";
import type { FieldProps } from "./env";

const RATIO_RE = /^(\d+):(\d+)$/;

/** True for a select whose options are all W:H ratios (Image / Video aspect). */
export const isAspectSpec = (options: readonly string[] | undefined) => !!options && options.length > 1 && options.every((o) => RATIO_RE.test(o));

/** Aspect-ratio chips with a small shape preview for each ratio. */
export const AspectChipsField = memo(function AspectChipsField({ spec, value, onChange }: FieldProps) {
  const cur = typeof value === "string" ? value : "";
  return (
    <FieldShell label={spec.label} help={spec.help} as="fieldset">
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={spec.label}>
        {(spec.options ?? []).map((o) => {
          const m = RATIO_RE.exec(o);
          const w = Number(m?.[1] ?? 1);
          const h = Number(m?.[2] ?? 1);
          const k = 18 / Math.max(w, h);
          const on = cur === o;
          return (
            <button
              key={o}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange(o)}
              className={cn("flex h-12 w-14 flex-col items-center justify-center gap-1 rounded-md border text-[11px] focus-visible:outline-2 focus-visible:outline-ring", on ? "border-accent bg-accent-soft font-medium" : "border-border-strong bg-surface hover:bg-surface-muted")}
            >
              <span aria-hidden="true" className={cn("block rounded-[2px] border", on ? "border-accent bg-accent/30" : "border-muted bg-surface-muted")} style={{ width: Math.max(6, w * k), height: Math.max(6, h * k) }} />
              {o}
            </button>
          );
        })}
      </div>
    </FieldShell>
  );
});

/** Icon picker for the Button block: a grid of the fixed icon set ("" = no icon). */
export const IconPickerField = memo(function IconPickerField({ spec, value, onChange }: FieldProps) {
  const cur = typeof value === "string" ? value : "";
  return (
    <FieldShell label={spec.label} help={spec.help} as="fieldset">
      <div className="grid grid-cols-6 gap-1.5" role="radiogroup" aria-label={spec.label}>
        {(spec.options ?? []).map((o) => (
          <button
            key={o || "none"}
            type="button"
            role="radio"
            aria-checked={cur === o}
            aria-label={o === "" ? "No icon" : o}
            title={o === "" ? "None" : o}
            onClick={() => onChange(o)}
            className={cn("flex h-9 items-center justify-center rounded-md border focus-visible:outline-2 focus-visible:outline-ring", cur === o ? "border-accent bg-accent-soft text-accent" : "border-border-strong bg-surface text-text hover:bg-surface-muted")}
          >
            {o === "" ? <span className="text-[10px] text-muted">None</span> : <FeatureIconSvg name={o} className="h-4 w-4" />}
          </button>
        ))}
      </div>
    </FieldShell>
  );
});

/**
 * Video source: the media API only accepts images, so videos are referenced by an https URL or an existing /uploads path
 * ending in .mp4 / .webm. Shows the same validation message as the model.
 */
export const VideoField = memo(function VideoField({ spec, value, onChange }: FieldProps) {
  const id = useId();
  const str = typeof value === "string" ? value : "";
  const err = str && !isVideoFileUrl(str) ? "Use an https:// URL or an existing /uploads path ending in .mp4 or .webm" : null;
  return (
    <FieldShell id={id} label={spec.label} help="Video upload is not available in the image library. Paste an https URL or an existing /uploads path ending in .mp4 or .webm." error={err}>
      <Input id={id} value={str} maxLength={spec.max ?? 2048} placeholder="https://example.com/video.mp4" inputMode="url" aria-invalid={err ? true : undefined} onChange={(e) => onChange(e.target.value)} />
    </FieldShell>
  );
});

/** Width with unit toggle (Full / px / %) combining the `widthMode` and `width` props. */
export const WidthUnitField = memo(function WidthUnitField({ mode, width, onMode, onWidth }: { mode: string; width: number; onMode: (m: string) => void; onWidth: (n: number) => void }) {
  const max = mode === "percent" ? 100 : 2000;
  return (
    <div className="space-y-2">
      <Segmented
        label="Width"
        value={mode}
        options={[
          { value: "auto", label: "Full" },
          { value: "px", label: "px" },
          { value: "percent", label: "%" },
        ]}
        onChange={(m) => {
          onMode(m);
          if (m === "percent" && width > 100) onWidth(100);
        }}
      />
      {mode !== "auto" && <NumberInput label={mode === "percent" ? "Width (%)" : "Width (px)"} value={Math.min(width, max)} min={1} max={max} unit={mode === "percent" ? "%" : "px"} scrub allowEmpty={false} onChange={(n) => n !== undefined && onWidth(n)} />}
    </div>
  );
});
