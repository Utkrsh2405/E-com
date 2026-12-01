"use client";

import { memo, useId } from "react";
import { ANIMATIONS, animationSchema } from "@/components/blocks/shared";
import { Button, Select, Switch } from "@/components/ui";
import { Slider } from "../controls/Slider";
import { isObj, type Obj } from "../util";
import type { StyleCtl } from "./style-model";

const LABEL: Record<string, string> = { none: "None", fade: "Fade in", "slide-up": "Slide up", "slide-left": "Slide in from right", zoom: "Zoom in" };
const DEFAULT = { type: "fade", duration: 600, delay: 0, once: true };

/** Replays the entrance animation on the block's canvas element (class b-<id>) by toggling the data attributes the stylesheet keys on. */
function replay(blockId: string) {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(blockId)) return;
  const el = document.querySelector<HTMLElement>(`.b-${blockId}`);
  if (!el) return;
  el.setAttribute("data-anim", "");
  el.removeAttribute("data-in");
  void el.offsetWidth; // force reflow so the transition restarts
  requestAnimationFrame(() => el.setAttribute("data-in", ""));
}

export const AnimationSection = memo(function AnimationSection({ ctl, blockId }: { ctl: StyleCtl; blockId: string }) {
  const id = useId();
  const a: Obj = isObj(ctl.style.animation) ? ctl.style.animation : {};
  const type = typeof a.type === "string" ? a.type : "none";
  const write = (p: Obj) => ctl.set("animation", { ...DEFAULT, ...a, ...p });
  return (
    <div className="space-y-3">
      <div>
        <label htmlFor={id} className="mb-1 block text-xs font-medium text-muted">
          Entrance animation
        </label>
        <Select id={id} value={type} onChange={(e) => (e.target.value === "none" ? ctl.set("animation", undefined) : write({ type: e.target.value }))} className="h-8 text-[13px]">
          {ANIMATIONS.map((t) => (
            <option key={t} value={t}>
              {LABEL[t]}
            </option>
          ))}
        </Select>
      </div>
      {type !== "none" && (
        <>
          <Slider label="Duration (ms)" value={typeof a.duration === "number" ? a.duration : 600} min={100} max={1500} step={50} unit="ms" schema={animationSchema.shape.duration} onChange={(n) => write({ duration: n ?? 600 })} />
          <Slider label="Delay (ms)" value={typeof a.delay === "number" ? a.delay : 0} min={0} max={1000} step={50} unit="ms" schema={animationSchema.shape.delay} onChange={(n) => write({ delay: n ?? 0 })} />
          <Switch checked={a.once !== false} onChange={(e) => write({ once: e.target.checked })} label="Play only once" />
          <Button size="sm" variant="secondary" onClick={() => replay(blockId)}>
            Preview animation
          </Button>
          <p className="text-[11px] text-muted">Respects the visitor&apos;s reduced-motion setting.</p>
        </>
      )}
    </div>
  );
});
