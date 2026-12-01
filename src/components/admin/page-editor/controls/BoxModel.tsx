"use client";

import { useState } from "react";
import { spacingSchema, type Spacing } from "@/components/blocks/shared";
import { cn } from "@/components/ui";
import { NumberInput } from "./NumberInput";

export type SpacingKey = keyof Spacing;
export type SpacingPatch = Partial<Record<SpacingKey, number | undefined>>;

const PRESETS = [0, 8, 16, 24, 32, 48, 64, 96];
const PAD: SpacingKey[] = ["paddingTop", "paddingRight", "paddingBottom", "paddingLeft"];
const MAR: SpacingKey[] = ["marginTop", "marginBottom"];
const SIDE: Record<SpacingKey, string> = {
  paddingTop: "Padding top",
  paddingRight: "Padding right",
  paddingBottom: "Padding bottom",
  paddingLeft: "Padding left",
  marginTop: "Margin top",
  marginBottom: "Margin bottom",
};
const RANGE: Record<SpacingKey, [number, number]> = {
  paddingTop: [0, 400],
  paddingRight: [0, 400],
  paddingBottom: [0, 400],
  paddingLeft: [0, 400],
  marginTop: [-100, 400],
  marginBottom: [-100, 400],
};

/**
 * Visual margin (outer) / padding (inner) editor. Margin supports top and bottom only (that is what the model stores).
 * `value` is the effective spacing; `overridden` marks sides that are set on the current device.
 */
export function BoxModel({ value, onChange, overridden }: { value: Spacing; onChange: (patch: SpacingPatch) => void; overridden?: ReadonlySet<SpacingKey> }) {
  const [padLink, setPadLink] = useState(false);
  const [marLink, setMarLink] = useState(false);
  const [active, setActive] = useState<SpacingKey>("paddingTop");

  const write = (key: SpacingKey, n: number | undefined) => {
    const group = PAD.includes(key) ? PAD : MAR;
    const linked = group === PAD ? padLink : marLink;
    const patch: SpacingPatch = {};
    for (const k of linked ? group : [key]) patch[k] = n;
    onChange(patch);
  };
  const applyPreset = (n: number) => {
    const group = PAD.includes(active) ? PAD : MAR;
    const linked = group === PAD ? padLink : marLink;
    const patch: SpacingPatch = {};
    for (const k of linked ? group : [active]) patch[k] = n;
    onChange(patch);
  };

  const field = (k: SpacingKey, short: string) => (
    <div className="relative w-[4.25rem]">
      <NumberInput
        label={`${SIDE[k]} (${short})`}
        scrub
        value={value[k]}
        onChange={(n) => write(k, n)}
        min={RANGE[k][0]}
        max={RANGE[k][1]}
        schema={spacingSchema.shape[k]}
        onFocus={() => setActive(k)}
        placeholder="auto"
      />
      {overridden?.has(k) && <span title="Overridden for this device" className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-accent" />}
    </div>
  );

  return (
    <div className="space-y-2">
      <div className="rounded-lg border border-dashed border-border-strong bg-surface-muted/60 p-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-muted">Margin (px)</span>
          <LinkToggle label="Link margin sides" on={marLink} onChange={setMarLink} />
        </div>
        <div className="mt-1 flex justify-center">{field("marginTop", "T")}</div>
        <div className="my-1 flex items-center gap-2">
          <div className="w-[4.25rem] shrink-0 text-center text-[11px] text-muted" title="The model stores top and bottom margins only">
            left/right: auto
          </div>
          <div className="min-w-0 flex-1 rounded-md border border-border-strong bg-surface p-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-muted">Padding (px)</span>
              <LinkToggle label="Link padding sides" on={padLink} onChange={setPadLink} />
            </div>
            <div className="mt-1 flex justify-center">{field("paddingTop", "T")}</div>
            <div className="my-1 flex items-center justify-between gap-1">
              {field("paddingLeft", "L")}
              <div className="h-8 min-w-6 flex-1 rounded bg-accent-soft" aria-hidden="true" />
              {field("paddingRight", "R")}
            </div>
            <div className="flex justify-center">{field("paddingBottom", "B")}</div>
          </div>
          <div className="w-[4.25rem] shrink-0 text-center text-[11px] text-muted">&nbsp;</div>
        </div>
        <div className="flex justify-center">{field("marginBottom", "B")}</div>
      </div>
      <div role="group" aria-label={`Spacing presets for ${SIDE[active]}${(PAD.includes(active) ? padLink : marLink) ? " (all linked sides)" : ""}`} className="flex flex-wrap items-center gap-1">
        <span className="mr-1 text-[11px] text-muted">Preset</span>
        {PRESETS.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => applyPreset(p)}
            className="h-6 min-w-8 rounded border border-border-strong bg-surface px-1.5 text-[11px] text-text hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-ring"
          >
            {p}
          </button>
        ))}
      </div>
    </div>
  );
}

function LinkToggle({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      title={label}
      onClick={() => onChange(!on)}
      className={cn("inline-flex h-6 w-6 items-center justify-center rounded border focus-visible:outline-2 focus-visible:outline-ring", on ? "border-accent bg-accent text-accent-foreground" : "border-border-strong bg-surface text-muted")}
    >
      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
      </svg>
    </button>
  );
}
