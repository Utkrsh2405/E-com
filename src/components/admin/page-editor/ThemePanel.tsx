"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { setThemeSettings } from "@/lib/pages/theme-actions";
import { BUTTON_STYLES, DEFAULT_THEME, FONT_KEYS, FONT_LABELS, THEME_TOKENS, themeCss, validateTheme, type FontKey, type ThemeSettings, type ThemeToken } from "@/lib/pages/theme-shared";
import { Button, Select } from "@/components/ui";
import { ColorPicker } from "./controls/ColorPicker";
import { Drawer } from "./controls/Drawer";
import { Segmented } from "./controls/Segmented";
import { Slider } from "./controls/Slider";
import { ContrastBadge } from "./panels/ContrastBadge";

export type ThemePanelProps = {
  onClose: () => void;
  /** Saved theme (defaults to the built-in theme). */
  initial?: ThemeSettings;
  /** Element that receives the live preview CSS variables (the editor canvas root). */
  previewTarget?: () => HTMLElement | null;
  /** Called on every change with the draft theme (alternative / addition to previewTarget). */
  onPreview?: (t: ThemeSettings) => void;
  /** Called after a successful save with the stored theme. */
  onSaved?: (t: ThemeSettings) => void;
  onToast?: (t: { kind: "ok" | "err" | "info"; text: string }) => void;
};

const LABEL: Record<ThemeToken, string> = { primary: "Primary", secondary: "Secondary", accent: "Accent", background: "Background", text: "Text", muted: "Muted" };

/** Applies the generator's `:root{--theme-...}` declarations as inline custom properties; returns the names it set. */
function applyVars(el: HTMLElement, t: ThemeSettings): string[] {
  const m = /^:root\{([^}]*)\}/.exec(themeCss(t));
  if (!m) return [];
  const names: string[] = [];
  for (const decl of m[1].split(";")) {
    const i = decl.indexOf(":");
    if (i < 0) continue;
    const name = decl.slice(0, i);
    if (!/^--theme-[a-z-]+$/.test(name)) continue;
    el.style.setProperty(name, decl.slice(i + 1));
    names.push(name);
  }
  return names;
}

/** Right-side drawer editing global theme settings with a live preview and contrast checks. */
export function ThemePanel({ onClose, initial = DEFAULT_THEME, previewTarget, onPreview, onSaved, onToast }: ThemePanelProps) {
  const [theme, setTheme] = useState<ThemeSettings>(initial);
  const [pending, start] = useTransition();
  const [status, setStatus] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const applied = useRef<{ el: HTMLElement; names: string[] } | null>(null);
  const previewRef = useRef({ previewTarget, onPreview });
  useEffect(() => {
    previewRef.current = { previewTarget, onPreview };
  });

  const clearPreview = useCallback(() => {
    const a = applied.current;
    if (a) for (const n of a.names) a.el.style.removeProperty(n);
    applied.current = null;
  }, []);

  // Live preview: CSS variables on the canvas root (cleared when the panel closes).
  useEffect(() => {
    const el = previewRef.current.previewTarget?.();
    if (el) {
      const names = applyVars(el, theme);
      applied.current = { el, names };
    }
    previewRef.current.onPreview?.(theme);
  }, [theme]);
  useEffect(() => clearPreview, [clearPreview]);

  const patch = (p: Partial<ThemeSettings>) => setTheme((t) => ({ ...t, ...p }));
  const color = (k: ThemeToken, v: string | undefined) => v && setTheme((t) => ({ ...t, colors: { ...t.colors, [k]: v } }));
  const font = (k: "heading" | "body", v: string) => setTheme((t) => ({ ...t, fonts: { ...t.fonts, [k]: v as FontKey } }));

  const say = (kind: "ok" | "err", text: string) => {
    setStatus({ kind, text });
    onToast?.({ kind, text });
  };
  const save = () => {
    const v = validateTheme(theme);
    if (!v.ok) return say("err", v.error);
    start(async () => {
      try {
        const r = await setThemeSettings(v.theme);
        if (!r.ok) return say("err", r.error);
        say("ok", "Theme saved");
        onSaved?.(r.theme);
      } catch (e) {
        say("err", e instanceof Error ? e.message : "Could not save the theme");
      }
    });
  };
  const reset = () => {
    setTheme(DEFAULT_THEME);
    setStatus(null);
    onToast?.({ kind: "info", text: "Theme reset to defaults. Save to keep it." });
  };

  const bg = theme.colors.background;
  return (
    <Drawer
      title="Theme settings"
      onClose={onClose}
      footer={
        <>
          <span role="status" aria-live="polite" className={`mr-auto text-sm ${status?.kind === "err" ? "text-danger" : "text-success"}`}>
            {status?.text}
          </span>
          <Button variant="ghost" onClick={reset} disabled={pending}>
            Reset to defaults
          </Button>
          <Button variant="primary" onClick={save} loading={pending}>
            Save theme
          </Button>
        </>
      }
    >
      <p className="text-sm text-muted">Changes preview live on the canvas. They apply to every page once saved.</p>
      <section aria-labelledby="th-colors" className="space-y-3">
        <h3 id="th-colors" className="text-sm font-semibold">
          Colors
        </h3>
        {THEME_TOKENS.map((k) => (
          <div key={k} className="space-y-1 rounded-lg border border-border p-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-medium">{LABEL[k]}</span>
              {k === "background" ? <ContrastBadge fg={theme.colors.text} bg={bg} label="Text" /> : <ContrastBadge fg={theme.colors[k]} bg={bg} label={LABEL[k]} />}
            </div>
            <ColorPicker label={`${LABEL[k]} color`} hexOnly value={theme.colors[k]} onChange={(v) => color(k, v)} />
          </div>
        ))}
        <p className="text-xs text-muted">Badges show contrast against the background color (4.5:1 or more is recommended for text).</p>
      </section>

      <section aria-labelledby="th-type" className="space-y-3">
        <h3 id="th-type" className="text-sm font-semibold">
          Typography
        </h3>
        {(["heading", "body"] as const).map((k) => (
          <label key={k} className="block text-xs font-medium text-muted">
            {k === "heading" ? "Heading font" : "Body font"}
            <Select value={theme.fonts[k]} onChange={(e) => font(k, e.target.value)} className="mt-1 h-9 text-[13px]">
              {FONT_KEYS.map((f) => (
                <option key={f} value={f}>
                  {FONT_LABELS[f]}
                </option>
              ))}
            </Select>
          </label>
        ))}
        <Slider label="Base font size (px)" value={theme.baseFontSize} min={14} max={20} unit="px" onChange={(v) => v && patch({ baseFontSize: v })} />
      </section>

      <section aria-labelledby="th-layout" className="space-y-3">
        <h3 id="th-layout" className="text-sm font-semibold">
          Layout and shape
        </h3>
        <Slider label="Corner radius (px)" value={theme.radius} min={0} max={24} unit="px" onChange={(v) => v !== undefined && patch({ radius: v })} />
        <Slider label="Container width (px)" value={theme.containerWidth} min={960} max={1600} step={8} unit="px" onChange={(v) => v && patch({ containerWidth: v })} />
        <Slider label="Spacing scale (%)" value={theme.spacingScale} min={80} max={140} step={5} unit="%" onChange={(v) => v && patch({ spacingScale: v })} />
        <Segmented label="Button style" value={theme.buttonStyle} options={BUTTON_STYLES.map((b) => ({ value: b, label: b.charAt(0).toUpperCase() + b.slice(1) }))} onChange={(b) => patch({ buttonStyle: b })} />
      </section>
    </Drawer>
  );
}
