"use client";

import { memo, useCallback, useId, useState, type KeyboardEvent } from "react";
import { CODE_EXAMPLES } from "@/components/blocks/custom-code-examples";
import { Alert, Select, Switch, Textarea, cn } from "@/components/ui";

type Lang = "html" | "css" | "js";
const TABS: { id: Lang; label: string; max: number }[] = [
  { id: "html", label: "HTML", max: 100_000 },
  { id: "css", label: "CSS", max: 50_000 },
  { id: "js", label: "JS", max: 50_000 },
];

type Props = {
  values: Record<Lang, string>;
  readOnly: boolean;
  onChange: (name: Lang, value: string) => void;
  /** Replace all three at once (example insertion). */
  onReplaceAll: (v: Record<Lang, string>) => void;
};

const str = (v: unknown) => (typeof v === "string" ? v : "");
const lineCount = (s: string) => (s === "" ? 0 : s.split("\n").length);

/** Tabbed HTML | CSS | JS editor (plain textarea, no editor library) for the CustomCode block. */
export const CodeField = memo(function CodeField({ values, readOnly, onChange, onReplaceAll }: Props) {
  const [tab, setTab] = useState<Lang>("html");
  const [wrap, setWrap] = useState(false);
  // Escape releases the Tab key trap until the textarea is focused again (keyboard users must be able to leave).
  const [trapTab, setTrapTab] = useState(true);
  const id = useId();
  const cur = TABS.find((t) => t.id === tab)!;
  const value = str(values[tab]);
  const lines = lineCount(value);

  const onKeyDown = useCallback(
    (e: KeyboardEvent<HTMLTextAreaElement>) => {
      if (readOnly) return;
      if (e.key === "Escape") {
        setTrapTab(false);
        return;
      }
      if (e.key !== "Tab" || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || !trapTab) return;
      e.preventDefault();
      const el = e.currentTarget;
      const { selectionStart: a, selectionEnd: b, value: v } = el;
      onChange(tab, `${v.slice(0, a)}  ${v.slice(b)}`);
      requestAnimationFrame(() => el.setSelectionRange(a + 2, a + 2));
    },
    [readOnly, trapTab, onChange, tab],
  );

  const insertExample = (exampleId: string) => {
    const ex = CODE_EXAMPLES.find((x) => x.id === exampleId);
    if (!ex) return;
    const hasCode = TABS.some((t) => str(values[t.id]).trim() !== "");
    if (hasCode && !window.confirm(`Replace the current HTML, CSS and JS with the "${ex.label}" example?`)) return;
    onReplaceAll({ html: ex.html, css: ex.css, js: ex.js });
  };

  return (
    <div className="space-y-3">
      <Alert tone="warning" title="Custom code runs on your public site">
        Custom code runs on your public site inside an isolated sandbox. It cannot access visitor sessions, but it can load external resources and track visitors. Only paste code you trust.
      </Alert>
      {readOnly && <Alert tone="info">You can reorder, restyle, hide or delete this block, but changing its code requires the pages:code permission.</Alert>}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="tablist" aria-label="Code language" className="flex gap-1">
          {TABS.map((t) => {
            const filled = str(values[t.id]) !== "";
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                id={`${id}-${t.id}-tab`}
                aria-selected={tab === t.id}
                aria-controls={`${id}-panel`}
                onClick={() => setTab(t.id)}
                className={cn(
                  "rounded-md border px-3 py-1 font-mono text-[13px]",
                  tab === t.id ? "border-accent bg-accent-soft text-accent-soft-foreground" : "border-border text-muted hover:text-text",
                )}
              >
                {t.label}
                {filled && <span className="sr-only"> (has code)</span>}
                {filled && (
                  <span aria-hidden="true" className="ml-1 text-accent">
                    •
                  </span>
                )}
              </button>
            );
          })}
        </div>
        {!readOnly && (
          <Select aria-label="Insert example" value="" onChange={(e) => insertExample(e.target.value)} className="h-8 w-auto max-w-[11rem] px-2 text-[13px]">
            <option value="">Insert example...</option>
            {CODE_EXAMPLES.map((x) => (
              <option key={x.id} value={x.id}>
                {x.label}
              </option>
            ))}
          </Select>
        )}
      </div>
      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${tab}-tab`} className="space-y-1.5">
        <Textarea
          rows={16}
          value={value}
          readOnly={readOnly}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          wrap={wrap ? "soft" : "off"}
          aria-label={`${cur.label} code`}
          aria-describedby={`${id}-hint`}
          aria-invalid={value.length > cur.max ? true : undefined}
          onChange={(e) => onChange(tab, e.target.value)}
          onKeyDown={onKeyDown}
          onFocus={() => setTrapTab(true)}
          className={cn("min-h-64 resize-y font-mono text-[13px] leading-5 [tab-size:2]", !wrap && "overflow-x-auto whitespace-pre")}
        />
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
          <span className={cn(value.length > cur.max && "font-medium text-danger")} aria-live="polite">
            {lines} {lines === 1 ? "line" : "lines"} · {value.length.toLocaleString()} / {cur.max.toLocaleString()} characters
          </span>
          <Switch checked={wrap} onChange={(e) => setWrap(e.target.checked)} label="Wrap lines" />
        </div>
        <p id={`${id}-hint`} className="text-xs text-muted">
          {readOnly ? "Read-only." : "Tab inserts two spaces. Press Esc, then Tab (or Shift+Tab) to move focus out of the editor."}
        </p>
      </div>
    </div>
  );
});
