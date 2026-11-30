"use client";

import { useEffect, useState, useTransition } from "react";
import { THEME_PRESETS } from "@/lib/pages/theme-presets";
import { applyThemePreset } from "@/lib/pages/theme-preset-actions";
import { FONT_STACKS, THEME_TOKENS, type ThemeSettings } from "@/lib/pages/theme-shared";
import { Button, cn } from "@/components/ui";

type Props = {
  /** Currently saved theme (restored on Cancel). */
  saved: ThemeSettings;
  onPreview: (t: ThemeSettings) => void;
  onApplied: (t: ThemeSettings) => void;
  onClose: () => void;
  onAdvanced: () => void;
  onToast: (t: { kind: "ok" | "err" | "info"; text: string }) => void;
};

/** "Colours & fonts": click a ready-made look to preview it live on the canvas, then apply to the whole site or cancel. */
export function PresetsPanel({ saved, onPreview, onApplied, onClose, onAdvanced, onToast }: Props) {
  const [picked, setPicked] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const preset = THEME_PRESETS.find((p) => p.id === picked) ?? null;

  useEffect(() => {
    onPreview(preset ? preset.settings : saved);
  }, [preset, saved, onPreview]);

  const cancel = () => {
    onPreview(saved);
    onClose();
  };
  const apply = () => {
    if (!preset) return;
    setErr(null);
    start(async () => {
      try {
        const r = await applyThemePreset(preset.id);
        if (!r.ok) {
          setErr(r.error);
          return;
        }
        onToast({ kind: "ok", text: `"${preset.name}" is now your look for the whole site` });
        onApplied(r.theme);
      } catch {
        setErr("Could not apply this look. Please try again.");
      }
    });
  };

  return (
    <div className="flex h-full min-h-0 flex-col" aria-label="Colours and fonts">
      <div className="border-b border-border p-3">
        <h2 className="text-base font-semibold text-text">Colours & fonts</h2>
        <p className="mt-0.5 text-[13px] text-muted">Click a look to see it on your page. Nothing changes until you apply it.</p>
      </div>
      <ul className="grid min-h-0 flex-1 grid-cols-2 gap-2 overflow-y-auto p-3">
        {THEME_PRESETS.map((p) => (
          <li key={p.id}>
            <button
              type="button"
              aria-pressed={picked === p.id}
              onClick={() => setPicked(p.id)}
              className={cn("flex h-full w-full flex-col gap-1.5 rounded-lg border border-border p-2 text-left hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-ring", picked === p.id && "border-accent bg-accent-soft")}
            >
              <span className="flex overflow-hidden rounded-md border border-border" aria-hidden="true">
                {THEME_TOKENS.map((t) => (
                  <span key={t} className="h-6 flex-1" style={{ backgroundColor: p.settings.colors[t] }} />
                ))}
              </span>
              <span className="text-sm font-semibold text-text" style={{ fontFamily: FONT_STACKS[p.settings.fonts.heading] }}>
                {p.name}
              </span>
              <span className="text-xs text-muted" style={{ fontFamily: FONT_STACKS[p.settings.fonts.body] }}>
                {p.description}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {err && (
        <p role="alert" className="px-3 pb-2 text-[13px] text-danger">
          {err}
        </p>
      )}
      <div className="space-y-2 border-t border-border p-3">
        <div className="flex gap-2">
          <Button variant="primary" className="flex-1" disabled={!preset} loading={pending} onClick={apply}>
            Apply to whole site
          </Button>
          <Button variant="secondary" onClick={cancel}>
            Cancel
          </Button>
        </div>
        <button type="button" onClick={onAdvanced} className="text-[13px] text-accent underline focus-visible:outline-2 focus-visible:outline-ring">
          Advanced theme settings
        </button>
      </div>
    </div>
  );
}
