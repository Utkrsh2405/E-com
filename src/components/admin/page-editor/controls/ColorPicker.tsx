"use client";

import { createContext, useContext, useId, useState } from "react";
import { HEX_RE } from "@/components/blocks/shared";
import { DEFAULT_COLORS, THEME_TOKENS, type ThemeToken } from "@/lib/pages/theme-shared";
import { Button, Input, cn } from "@/components/ui";

/** Live theme colors used to paint token swatches (provided by the Inspector). */
export const ThemeColorsContext = createContext<Record<ThemeToken, string>>(DEFAULT_COLORS);

const TOKEN_LABEL: Record<ThemeToken, string> = { primary: "Primary", secondary: "Secondary", accent: "Accent", background: "Background", text: "Text", muted: "Muted" };

const expand = (v: string) => (v.length === 4 ? "#" + [...v.slice(1)].map((c) => c + c).join("") : v);

/**
 * Color control: theme token swatches + native picker + validated hex input.
 * Value is a hex string, a theme token name, or "" (unset). Commits only valid values.
 */
export function ColorPicker({
  label,
  value,
  onChange,
  allowEmpty = false,
  hexOnly = false,
}: {
  label: string;
  value: string | undefined;
  onChange: (v: string | undefined) => void;
  allowEmpty?: boolean;
  /** Only hex values (no theme tokens). */
  hexOnly?: boolean;
}) {
  const id = useId();
  const colors = useContext(ThemeColorsContext);
  const v = value ?? "";
  const isToken = (THEME_TOKENS as readonly string[]).includes(v);
  const hexNow = isToken ? colors[v as ThemeToken] : v;
  const [editing, setEditing] = useState<string | null>(null);
  const text = editing ?? (isToken ? "" : v);
  const invalid = text !== "" && !HEX_RE.test(text);
  const picker = HEX_RE.test(hexNow) ? expand(hexNow) : "#ffffff";
  return (
    <fieldset className="min-w-0 space-y-1.5 border-0 p-0">
      <legend className="p-0 text-xs font-medium text-muted">
        {label}
        {isToken && <span className="ml-1 font-normal">(theme: {TOKEN_LABEL[v as ThemeToken]})</span>}
      </legend>
      {!hexOnly && (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={`${label} theme colors`}>
          {THEME_TOKENS.map((t) => (
            <button
              key={t}
              type="button"
              title={`${TOKEN_LABEL[t]} ${colors[t]}`}
              aria-label={`${TOKEN_LABEL[t]} theme color`}
              aria-pressed={v === t}
              onClick={() => onChange(t)}
              style={{ backgroundColor: colors[t] }}
              className={cn("h-6 w-6 rounded-full border border-border-strong focus-visible:outline-2 focus-visible:outline-ring", v === t && "ring-2 ring-accent ring-offset-2")}
            />
          ))}
        </div>
      )}
      <div className="flex items-center gap-2">
        <input
          type="color"
          aria-label={`${label} picker`}
          value={picker}
          onChange={(e) => onChange(e.target.value)}
          className="h-8 w-9 shrink-0 cursor-pointer rounded border border-border-strong bg-transparent p-0.5"
        />
        <Input
          id={id}
          aria-label={`${label} hex`}
          value={text}
          maxLength={7}
          onBlur={() => setEditing(null)}
          placeholder={isToken ? hexNow : "#1a2b3c"}
          aria-invalid={invalid ? true : undefined}
          onChange={(e) => {
            const t = e.target.value.trim();
            setEditing(t);
            if (HEX_RE.test(t)) onChange(t.toLowerCase());
            else if (t === "" && allowEmpty) onChange(undefined);
          }}
          className="h-8 min-w-0 flex-1 px-2 font-mono text-[13px]"
        />
        {allowEmpty && v !== "" && (
          <Button size="sm" variant="ghost" onClick={() => onChange(undefined)} aria-label={`Clear ${label}`}>
            Clear
          </Button>
        )}
      </div>
      {invalid && (
        <p role="alert" className="text-[11px] text-danger">
          Use a hex color like #1a2b3c
        </p>
      )}
    </fieldset>
  );
}
