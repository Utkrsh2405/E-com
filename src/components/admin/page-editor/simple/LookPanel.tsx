"use client";

import { memo, useId, useState, type ReactNode } from "react";
import { HEX_RE } from "@/components/blocks/shared";
import type { Block } from "@/components/blocks/tree";
import type { ThemeToken } from "@/lib/pages/theme-shared";
import { Checkbox, Select, cn } from "@/components/ui";
import { Ico } from "../icons";
import { MediaPicker } from "../MediaPicker";
import { isObj, type MediaPick } from "../util";
import {
  ANIM_OPTIONS, BG_PRESETS, CORNER_PRESETS, SPACE_PRESETS, WIDTH_PRESETS, TEXT_DARK, TEXT_LIGHT, alignOf, animOf, animationFor, bgPresetOf, bgValueFor, borderFor, cornerOf, photoOf, showOn, spacePresetOf, spacingFor, textPresetOf, textValueFor, widthOf,
  type Align, type BgPreset, type CornerPreset, type SpacePreset, type TextPreset, type WidthPreset,
} from "./StylePresets";

type OnStyle = (name: string, value: unknown) => void;
const styleOf = (b: Block): Record<string, unknown> => (isObj(b.props.style) ? b.props.style : {});

const ring = "ring-2 ring-accent ring-offset-2 ring-offset-surface";
const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

function Group({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <fieldset className="min-w-0 space-y-2 border-0 p-0">
      <legend className="p-0 text-sm font-semibold text-text">{label}</legend>
      {hint && <p className="-mt-1 text-[13px] text-muted">{hint}</p>}
      {children}
    </fieldset>
  );
}

/** A row of big option buttons. Arrow keys move between options (roving tabindex is not needed: each is a real button). */
function Choice({ label, active, onClick, children, className }: { label: string; active: boolean; onClick: () => void; children?: ReactNode; className?: string }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "flex min-h-14 flex-1 flex-col items-center justify-center gap-1 rounded-xl border bg-surface px-2 py-2 text-[13px] font-medium text-text transition-colors hover:bg-surface-muted motion-reduce:transition-none",
        active ? cn("border-accent bg-accent-soft", "ring-1 ring-accent") : "border-border",
        focus,
        className,
      )}
    >
      {children}
      <span>{label}</span>
    </button>
  );
}

function Swatch({ label, active, onClick, paint }: { label: string; active: boolean; onClick: () => void; paint: string }) {
  return (
    <button type="button" aria-pressed={active} onClick={onClick} className={cn("group flex w-[4.25rem] flex-col items-center gap-1.5 rounded-lg p-1 text-center text-xs text-text", focus)}>
      <span aria-hidden="true" style={{ background: paint }} className={cn("flex h-11 w-11 items-center justify-center rounded-full border border-border-strong shadow-sm transition-transform group-hover:scale-105 motion-reduce:transition-none", active && ring)}>
        {active && <Ico name="check" className={cn("h-4 w-4", paint === TEXT_LIGHT || paint.startsWith("#1") ? "text-white" : "text-neutral-900")} />}
      </span>
      {label}
    </button>
  );
}

const SPACE_ICON: Record<string, number> = { none: 0, small: 1, medium: 2, large: 3 };
const SpaceGlyph = ({ id }: { id: string }) => (
  <span aria-hidden="true" className="flex h-7 w-8 flex-col items-center justify-center rounded border border-dashed border-border-strong">
    <span className="rounded-sm bg-current" style={{ width: 14, height: 3, marginBlock: SPACE_ICON[id] * 1.5 }} />
  </span>
);
const Bars = ({ align }: { align: Align }) => (
  <span aria-hidden="true" className={cn("flex h-7 w-7 flex-col justify-center gap-[3px]", align === "center" ? "items-center" : align === "right" ? "items-end" : "items-start")}>
    <span className="h-[3px] w-6 rounded-sm bg-current" />
    <span className="h-[3px] w-4 rounded-sm bg-current" />
    <span className="h-[3px] w-5 rounded-sm bg-current" />
  </span>
);
const Corner = ({ r }: { r: number }) => <span aria-hidden="true" className="block h-7 w-7 border-l-[3px] border-t-[3px] border-current" style={{ borderTopLeftRadius: Math.min(r, 14) }} />;

function Photo({ style, onStyle }: { style: Record<string, unknown>; onStyle: OnStyle }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const p = photoOf(style);
  const write = (url: string, alt: string, darkness: number) => onStyle("background", bgValueFor("photo", { url, alt, darkness }));
  return (
    <div className="space-y-3 rounded-xl border border-border bg-surface-muted/40 p-3">
      <div className="flex items-center gap-3">
        <div className="flex h-14 w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-surface text-muted">
          {p.url ? (
            // eslint-disable-next-line @next/next/no-img-element -- media hosts are admin-configured
            <img src={p.url} alt="" className="h-full w-full object-cover" />
          ) : (
            <Ico name="image" className="h-5 w-5" />
          )}
        </div>
        <button type="button" onClick={() => setOpen(true)} className={cn("h-10 rounded-lg border border-border-strong bg-surface px-3 text-sm font-medium text-text hover:bg-surface-muted", focus)}>
          {p.url ? "Change photo" : "Choose a photo"}
        </button>
      </div>
      <div>
        <label htmlFor={id} className="flex justify-between text-[13px] font-medium text-text">
          <span>Make it darker so text is easy to read</span>
          <span className="tabular-nums text-muted">{p.darkness}%</span>
        </label>
        <input id={id} type="range" min={0} max={90} step={5} value={p.darkness} onChange={(e) => write(p.url, p.alt, Number(e.target.value))} className="mt-2 w-full accent-[var(--color-accent)]" />
      </div>
      {open && (
        <MediaPicker
          title="Choose a background photo"
          onClose={() => setOpen(false)}
          onSelect={(items: MediaPick[]) => {
            const m = items[0];
            if (m) write(m.url, "", p.darkness || 30);
          }}
        />
      )}
    </div>
  );
}

/** The Style tab: a handful of big visual presets. Each writes existing validated props.style keys. */
export const LookPanel = memo(function LookPanel({ block, colors, onStyle }: { block: Block; colors: Record<ThemeToken, string>; onStyle: OnStyle }) {
  void colors;
  const s = styleOf(block);
  const bg = bgPresetOf(s);
  const text = textPresetOf(s);
  const space = spacePresetOf(s);
  const align = alignOf(s);
  const width = widthOf(s);
  const corner = cornerOf(s);
  const anim = animOf(s);
  const show = showOn(s);
  const customId = useId();
  const customHex = typeof s.background === "string" && HEX_RE.test(s.background) ? (s.background.length === 4 ? "#" + [...s.background.slice(1)].map((c) => c + c).join("") : s.background) : "#ffffff";
  const bgPaint: Record<string, string> = { light: "#ffffff", soft: "#f5f5f5", brand: colors.primary, dark: "#171717", photo: "linear-gradient(135deg,#94a3b8,#475569)" };
  const pickBg = (p: BgPreset) => {
    if (p === "photo") {
      const cur = photoOf(s);
      onStyle("background", bgValueFor("photo", { url: cur.url, alt: cur.alt, darkness: cur.darkness || 30 }));
    } else onStyle("background", bgValueFor(p));
  };
  const pickText = (p: Exclude<TextPreset, "custom">) => onStyle("textColor", textValueFor(p));

  return (
    <div className="space-y-6">
      <Group label="Background">
        <div role="group" aria-label="Background" className="flex flex-wrap gap-x-1 gap-y-2">
          {BG_PRESETS.map((p) => (
            <Swatch key={p.id} label={p.label} active={bg === p.id} onClick={() => pickBg(p.id)} paint={bgPaint[p.id]} />
          ))}
          <label htmlFor={customId} className={cn("group flex w-[4.25rem] cursor-pointer flex-col items-center gap-1.5 rounded-lg p-1 text-center text-xs text-text", "focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring")}>
            <span aria-hidden="true" style={{ background: bg === "custom" ? customHex : "conic-gradient(red, yellow, lime, aqua, blue, magenta, red)" }} className={cn("flex h-11 w-11 items-center justify-center rounded-full border border-border-strong shadow-sm", bg === "custom" && ring)} />
            Custom
            <input id={customId} type="color" aria-pressed={bg === "custom"} value={customHex} onChange={(e) => onStyle("background", bgValueFor("custom", e.target.value))} className="sr-only" />
          </label>
        </div>
        {bg === "photo" && <Photo style={s} onStyle={onStyle} />}
      </Group>

      <Group label="Text colour" hint="Automatic picks what looks best.">
        <div role="group" aria-label="Text colour" className="flex flex-wrap gap-x-1">
          <Swatch label="Auto" active={text === "auto"} onClick={() => pickText("auto")} paint="linear-gradient(135deg,#ffffff 50%,#111827 50%)" />
          <Swatch label="Light" active={text === "light"} onClick={() => pickText("light")} paint={TEXT_LIGHT} />
          <Swatch label="Dark" active={text === "dark"} onClick={() => pickText("dark")} paint={TEXT_DARK} />
        </div>
      </Group>

      <Group label="Space around">
        <div className="flex gap-2">
          {SPACE_PRESETS.map((p) => (
            <Choice key={p.id} label={p.label} active={space === p.id} onClick={() => onStyle("spacing", spacingFor(s, p.id))}>
              <SpaceGlyph id={p.id} />
            </Choice>
          ))}
        </div>
        {(space as SpacePreset) === "custom" && <p className="text-[13px] text-muted">Using custom spacing. Pick a size to replace it.</p>}
      </Group>

      <Group label="Alignment">
        <div className="flex gap-2">
          {(["left", "center", "right"] as const).map((a) => (
            <Choice key={a} label={a === "center" ? "Centre" : a === "left" ? "Left" : "Right"} active={align === a} onClick={() => onStyle("textAlign", a)}>
              <Bars align={a} />
            </Choice>
          ))}
        </div>
      </Group>

      <Group label="Width">
        <div role="group" aria-label="Width" className="inline-flex w-full rounded-lg border border-border bg-surface-muted p-0.5">
          {WIDTH_PRESETS.map((w) => (
            <button key={w.id} type="button" aria-pressed={width === (w.id as WidthPreset)} onClick={() => onStyle("width", w.id)} className={cn("h-9 flex-1 rounded-md text-[13px] font-medium", focus, width === w.id ? "bg-surface text-text shadow-sm" : "text-muted hover:text-text")}>
              {w.label}
            </button>
          ))}
        </div>
      </Group>

      <Group label="Rounded corners">
        <div role="group" aria-label="Rounded corners" className="inline-flex w-full rounded-lg border border-border bg-surface-muted p-0.5">
          {CORNER_PRESETS.map((c) => (
            <button key={c.id} type="button" aria-pressed={corner === (c.id as CornerPreset)} onClick={() => onStyle("border", borderFor(s, c.id))} className={cn("h-9 flex-1 rounded-md text-[13px] font-medium", focus, corner === c.id ? "bg-surface text-text shadow-sm" : "text-muted hover:text-text")}>
              {c.label}
            </button>
          ))}
        </div>
      </Group>

      <Group label="Show on">
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          <Checkbox label="Computer" checked={show.computer} onChange={(e) => onStyle("hideOnDesktop", e.target.checked ? undefined : true)} />
          <Checkbox label="Phone" checked={show.phone} onChange={(e) => onStyle("hideOnMobile", e.target.checked ? undefined : true)} />
        </div>
      </Group>

      <Group label="Animation">
        <Select aria-label="Animation" value={anim} onChange={(e) => e.target.value !== "other" && onStyle("animation", animationFor(s, e.target.value as "none" | "fade" | "slide-up"))} className="h-11 text-base">
          {ANIM_OPTIONS.map((a) => (
            <option key={a.id} value={a.id}>
              {a.label}
            </option>
          ))}
          {anim === "other" && <option value="other">Custom (set under More options)</option>}
        </Select>
      </Group>
    </div>
  );
});

