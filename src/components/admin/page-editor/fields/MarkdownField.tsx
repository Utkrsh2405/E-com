"use client";

import { memo, useId, useState } from "react";
import { Markdown } from "@/components/blocks/markdown";
import { Textarea, cn } from "@/components/ui";
import { Ico } from "../icons";
import { FieldShell } from "./FieldShell";
import type { FieldProps } from "./env";

type Edit = { text: string; start: number; end: number };

function wrap(text: string, s: number, e: number, before: string, after: string, placeholder: string): Edit {
  const sel = text.slice(s, e) || placeholder;
  const out = text.slice(0, s) + before + sel + after + text.slice(e);
  return { text: out, start: s + before.length, end: s + before.length + sel.length };
}

function prefixLines(text: string, s: number, e: number, prefix: (i: number) => string): Edit {
  const lineStart = text.lastIndexOf("\n", s - 1) + 1;
  let lineEnd = text.indexOf("\n", e);
  if (lineEnd === -1) lineEnd = text.length;
  const lines = text.slice(lineStart, lineEnd).split("\n");
  const body = lines.map((l, i) => prefix(i) + l).join("\n");
  const out = text.slice(0, lineStart) + body + text.slice(lineEnd);
  return { text: out, start: lineStart, end: lineStart + body.length };
}

const TOOLS: { id: string; label: string; icon: string; run: (t: string, s: number, e: number) => Edit }[] = [
  { id: "bold", label: "Bold", icon: "bold", run: (t, s, e) => wrap(t, s, e, "**", "**", "bold text") },
  { id: "italic", label: "Italic", icon: "italic", run: (t, s, e) => wrap(t, s, e, "*", "*", "italic text") },
  { id: "h2", label: "Heading 2", icon: "h2", run: (t, s, e) => prefixLines(t, s, e, () => "## ") },
  { id: "h3", label: "Heading 3", icon: "h3", run: (t, s, e) => prefixLines(t, s, e, () => "### ") },
  { id: "ul", label: "Bulleted list", icon: "ul", run: (t, s, e) => prefixLines(t, s, e, () => "- ") },
  { id: "ol", label: "Numbered list", icon: "ol", run: (t, s, e) => prefixLines(t, s, e, (i) => `${i + 1}. `) },
  { id: "link", label: "Link", icon: "link", run: (t, s, e) => wrap(t, s, e, "[", "](https://)", "link text") },
];

export const MarkdownField = memo(function MarkdownField({ spec, value, onChange }: FieldProps) {
  const id = useId();
  const getEl = () => document.getElementById(id) as HTMLTextAreaElement | null;
  const [preview, setPreview] = useState(false);
  const text = typeof value === "string" ? value : "";
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;

  function apply(tool: (typeof TOOLS)[number]) {
    const el = getEl();
    const s = el?.selectionStart ?? text.length;
    const e = el?.selectionEnd ?? text.length;
    const r = tool.run(text, s, e);
    if (spec.max && r.text.length > spec.max) return;
    onChange(r.text);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(r.start, r.end);
    });
  }

  return (
    <FieldShell id={id} label={spec.label} help={spec.help} required={spec.required}>
      <div className="rounded-lg border border-border-strong bg-surface focus-within:border-ring">
        <div role="toolbar" aria-label="Formatting" className="flex flex-wrap items-center gap-0.5 border-b border-border px-1 py-1">
          {TOOLS.map((t) => (
            <button
              key={t.id}
              type="button"
              title={t.label}
              aria-label={t.label}
              disabled={preview}
              onClick={() => apply(t)}
              className="inline-flex h-7 w-7 items-center justify-center rounded text-muted hover:bg-surface-muted hover:text-text focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-40"
            >
              <Ico name={t.icon} />
            </button>
          ))}
          <button
            type="button"
            aria-pressed={preview}
            onClick={() => setPreview((p) => !p)}
            className={cn("ml-auto inline-flex h-7 items-center gap-1 rounded px-2 text-xs hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-ring", preview ? "bg-accent-soft text-accent-soft-foreground" : "text-muted")}
          >
            <Ico name="eye" className="h-3.5 w-3.5" />
            Preview
          </button>
        </div>
        {preview ? (
          <div className="prose-sm min-h-[7rem] space-y-2 px-3 py-2 text-sm text-text" aria-label="Markdown preview">
            {text.trim() ? <Markdown source={text} /> : <p className="text-muted">Nothing to preview.</p>}
          </div>
        ) : (
          <Textarea
            id={id}
            rows={7}
            maxLength={spec.max}
            placeholder={spec.placeholder}
            value={text}
            onChange={(e) => onChange(e.target.value)}
            className="rounded-none border-0 focus-visible:outline-none"
          />
        )}
      </div>
      <p className="text-right text-xs text-muted" aria-live="off">
        {words} {words === 1 ? "word" : "words"}
        {spec.max ? ` - ${text.length}/${spec.max} characters` : ""}
      </p>
    </FieldShell>
  );
});
