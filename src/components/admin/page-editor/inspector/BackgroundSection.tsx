/* eslint-disable @next/next/no-img-element -- media hosts are admin-configured */
"use client";

import { memo, useState } from "react";
import { BACKGROUND_PRESETS, HEX_RE, backgroundObjectSchema } from "@/components/blocks/shared";
import { isSafeUrl } from "@/components/blocks/safe-core";
import { Button, Input, Switch, Select, cn } from "@/components/ui";
import { AngleDial } from "../controls/AngleDial";
import { ColorPicker } from "../controls/ColorPicker";
import { PositionGrid } from "../controls/PositionGrid";
import { Segmented } from "../controls/Segmented";
import { Slider } from "../controls/Slider";
import { MediaPicker } from "../lazy-media";
import { isObj, type Obj } from "../util";
import type { StyleCtl } from "./style-model";

type BgType = "none" | "color" | "gradient" | "image";
const TYPES = [
  { value: "none", label: "None" },
  { value: "color", label: "Color" },
  { value: "gradient", label: "Gradient" },
  { value: "image", label: "Image" },
] as const;

/** Normalise legacy (preset / hex string) and v2 (object) backgrounds to one object shape for editing. */
function readBg(v: unknown): { type: BgType; preset: string | null; obj: Obj } {
  if (isObj(v)) {
    const t = v.type;
    return { type: t === "color" || t === "gradient" || t === "image" ? t : "none", preset: null, obj: v };
  }
  if (typeof v === "string" && HEX_RE.test(v)) return { type: "color", preset: null, obj: { type: "color", color: v } };
  if (typeof v === "string" && v !== "none" && (BACKGROUND_PRESETS as readonly string[]).includes(v)) return { type: "color", preset: v, obj: { type: "color" } };
  return { type: "none", preset: null, obj: { type: "none" } };
}

export const BackgroundSection = memo(function BackgroundSection({ ctl }: { ctl: StyleCtl }) {
  const bg = readBg(ctl.style.background);
  const [pick, setPick] = useState(false);
  const write = (obj: Obj) => {
    const r = backgroundObjectSchema.safeParse(obj);
    // Only write shapes the model accepts; invalid intermediate states are kept in the UI by not writing.
    if (r.success) ctl.set("background", obj);
  };
  const patch = (p: Obj) => write({ ...bg.obj, ...p });
  const sub = (key: string) => (isObj(bg.obj[key]) ? (bg.obj[key] as Obj) : {});
  const grad = sub("gradient");
  const img = sub("image");
  const ov = sub("overlay");
  const imgUrl = typeof img.url === "string" ? img.url : "";
  const urlErr = imgUrl && !isSafeUrl(imgUrl) ? "Use an https:// URL or a /path" : null;

  const setType = (t: BgType) => {
    if (t === "none") return ctl.set("background", undefined);
    if (t === "color" && bg.preset) return ctl.set("background", bg.preset);
    write({ ...bg.obj, type: t });
  };

  return (
    <div className="space-y-3">
      <Segmented label="Background type" value={bg.type} options={TYPES} onChange={setType} />

      {bg.type === "color" && (
        <div className="space-y-2">
          <div role="group" aria-label="Preset backgrounds" className="flex flex-wrap gap-1">
            {BACKGROUND_PRESETS.filter((p) => p !== "none").map((p) => (
              <button
                key={p}
                type="button"
                aria-pressed={bg.preset === p}
                onClick={() => ctl.set("background", p)}
                className={cn("h-7 rounded border px-2 text-xs capitalize focus-visible:outline-2 focus-visible:outline-ring", bg.preset === p ? "border-accent bg-accent-soft font-medium" : "border-border-strong bg-surface")}
              >
                {p}
              </button>
            ))}
          </div>
          <ColorPicker label="Background color" value={bg.preset ? undefined : typeof bg.obj.color === "string" ? bg.obj.color : undefined} onChange={(v) => write({ type: "color", color: v })} />
        </div>
      )}

      {bg.type === "gradient" && (
        <div className="space-y-3">
          <div className="h-10 rounded-md border border-border" aria-hidden="true" style={{ background: gradientPreview(grad) }} />
          <ColorPicker label="Start color" value={str(grad.from, "#4f46e5")} onChange={(v) => v && patch({ gradient: { ...grad, from: v } })} />
          <Switch checked={typeof grad.via === "string" && grad.via !== ""} onChange={(e) => patch({ gradient: { ...grad, via: e.target.checked ? "#ec4899" : undefined } })} label="Add a middle stop" />
          {typeof grad.via === "string" && grad.via !== "" && <ColorPicker label="Middle color" value={grad.via} onChange={(v) => v && patch({ gradient: { ...grad, via: v } })} />}
          <ColorPicker label="End color" value={str(grad.to, "#9333ea")} onChange={(v) => v && patch({ gradient: { ...grad, to: v } })} />
          <AngleDial label="Gradient angle" value={typeof grad.angle === "number" ? grad.angle : 135} onChange={(n) => patch({ gradient: { ...grad, angle: n } })} />
        </div>
      )}

      {bg.type === "image" && (
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-surface-muted">
              {imgUrl && !urlErr ? <img src={imgUrl} alt="" className="h-full w-full object-cover" /> : <span className="text-[11px] text-muted">No image</span>}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" onClick={() => setPick(true)}>
                {imgUrl ? "Replace" : "Choose image"}
              </Button>
              {imgUrl && (
                <Button size="sm" variant="ghost" className="text-danger" onClick={() => patch({ image: { ...img, url: "" } })}>
                  Remove
                </Button>
              )}
            </div>
          </div>
          <div>
            <label htmlFor="bg-url" className="mb-1 block text-xs font-medium text-muted">
              Image URL
            </label>
            <Input id="bg-url" value={imgUrl} maxLength={2048} aria-invalid={urlErr ? true : undefined} placeholder="https://... or /uploads/..." onChange={(e) => patch({ image: { ...img, url: e.target.value } })} className="h-8 text-[13px]" />
            {urlErr && (
              <p role="alert" className="mt-1 text-[11px] text-danger">
                {urlErr}
              </p>
            )}
          </div>
          <PositionGrid label="Position" value={str(img.position, "center")} onChange={(p) => patch({ image: { ...img, position: p } })} />
          <Segmented
            label="Size"
            value={str(img.size, "cover") as "cover" | "contain" | "auto"}
            options={[
              { value: "cover", label: "Cover" },
              { value: "contain", label: "Contain" },
              { value: "auto", label: "Auto" },
            ]}
            onChange={(v) => patch({ image: { ...img, size: v } })}
          />
          <div>
            <label htmlFor="bg-repeat" className="mb-1 block text-xs font-medium text-muted">
              Repeat
            </label>
            <Select id="bg-repeat" value={str(img.repeat, "no-repeat")} onChange={(e) => patch({ image: { ...img, repeat: e.target.value } })} className="h-8 text-[13px]">
              <option value="no-repeat">No repeat</option>
              <option value="repeat">Repeat</option>
              <option value="repeat-x">Repeat horizontally</option>
              <option value="repeat-y">Repeat vertically</option>
            </Select>
          </div>
          <Switch checked={img.fixed === true} onChange={(e) => patch({ image: { ...img, fixed: e.target.checked } })} label="Fixed (parallax) background" />
          <div className="space-y-2 border-t border-border pt-3">
            <ColorPicker label="Overlay color" hexOnly value={str(ov.color, "#000000")} onChange={(v) => v && patch({ overlay: { ...ov, color: v } })} />
            <Slider label="Overlay opacity (%)" value={typeof ov.opacity === "number" ? ov.opacity : 0} min={0} max={90} step={5} unit="%" schema={undefined} onChange={(n) => patch({ overlay: { ...ov, color: str(ov.color, "#000000"), opacity: n ?? 0 } })} />
          </div>
          {pick && (
            <MediaPicker
              title="Background image"
              onClose={() => setPick(false)}
              onSelect={(items) => {
                const p = items[0];
                if (p) patch({ image: { ...img, url: p.url, alt: p.alt || str(img.alt, "") } });
              }}
            />
          )}
        </div>
      )}
    </div>
  );
});

const str = (v: unknown, d: string) => (typeof v === "string" && v ? v : d);

/** Preview only: stops are validated hex/token values so they are safe to interpolate; tokens fall back to a neutral color. */
function gradientPreview(g: Obj): string {
  const c = (v: unknown, d: string) => (typeof v === "string" && HEX_RE.test(v) ? v : d);
  const angle = typeof g.angle === "number" ? Math.min(360, Math.max(0, Math.round(g.angle))) : 135;
  const stops = [c(g.from, "#4f46e5"), typeof g.via === "string" && HEX_RE.test(g.via) ? g.via : null, c(g.to, "#9333ea")].filter(Boolean).join(",");
  return `linear-gradient(${angle}deg,${stops})`;
}
