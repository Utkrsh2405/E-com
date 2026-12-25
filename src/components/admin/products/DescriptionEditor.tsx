"use client";

import { useRef, useState } from "react";
import { Markdown } from "@/components/blocks/markdown";
import { Button, Textarea, cn } from "@/components/ui";

type Tool = { label: string; title: string; run: (sel: string) => { text: string; cursorBack?: number } };

const TOOLS: Tool[] = [
  { label: "B", title: "Bold (Ctrl+B)", run: (s) => ({ text: `**${s || "bold"}**` }) },
  { label: "I", title: "Italic (Ctrl+I)", run: (s) => ({ text: `*${s || "italic"}*` }) },
  { label: "H2", title: "Heading", run: (s) => ({ text: `\n\n## ${s || "Heading"}\n\n` }) },
  { label: "H3", title: "Sub-heading", run: (s) => ({ text: `\n\n### ${s || "Sub-heading"}\n\n` }) },
  { label: "List", title: "Bulleted list", run: (s) => ({ text: `\n\n${(s || "Item one\nItem two").split("\n").map((l) => `- ${l}`).join("\n")}\n\n` }) },
  { label: "Link", title: "Link (Ctrl+K)", run: (s) => ({ text: `[${s || "text"}](https://)` }) },
];

/** Markdown textarea with a toolbar and a live preview (rendered by the safe storefront subset renderer). */
export function DescriptionEditor({ value, onChange, error }: { value: string; onChange: (v: string) => void; error?: string }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState<"write" | "preview" | "split">("write");

  function apply(t: Tool) {
    const el = wrap.current?.querySelector("textarea");
    if (!el) return;
    const { selectionStart: a, selectionEnd: b } = el;
    const out = t.run(value.slice(a, b));
    const next = value.slice(0, a) + out.text + value.slice(b);
    onChange(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = a + out.text.length - (out.cursorBack ?? 0);
      el.setSelectionRange(pos, pos);
    });
  }

  function onKey(e: React.KeyboardEvent) {
    if (!(e.ctrlKey || e.metaKey)) return;
    const k = e.key.toLowerCase();
    const tool = k === "b" ? TOOLS[0] : k === "i" ? TOOLS[1] : k === "k" ? TOOLS[5] : null;
    if (tool) {
      e.preventDefault();
      apply(tool);
    }
  }

  const words = value.trim() ? value.trim().split(/\s+/).length : 0;
  const preview = (
    <div className="min-h-40 rounded-lg border border-border bg-surface-muted p-4 text-sm">
      {value.trim() ? <Markdown source={value} /> : <p className="text-muted">Nothing to preview yet.</p>}
    </div>
  );

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-1" role="toolbar" aria-label="Formatting">
        {TOOLS.map((t) => (
          <Button key={t.label} type="button" size="sm" variant="secondary" title={t.title} aria-label={t.title} onClick={() => apply(t)} disabled={tab === "preview"}>
            <span className={cn(t.label === "B" && "font-bold", t.label === "I" && "italic")}>{t.label}</span>
          </Button>
        ))}
        <div className="ml-auto inline-flex rounded-lg border border-border p-0.5 text-xs" role="tablist" aria-label="Editor mode">
          {(["write", "split", "preview"] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={tab === m}
              onClick={() => setTab(m)}
              className={cn("rounded-md px-2.5 py-1 capitalize", tab === m ? "bg-accent text-accent-foreground" : "text-muted hover:text-text")}
            >
              {m}
            </button>
          ))}
        </div>
      </div>
      <div ref={wrap} className={cn("grid gap-3", tab === "split" && "md:grid-cols-2")}>
        {tab !== "preview" && (
          <Textarea
            id="description"
            value={value}
            rows={10}
            maxLength={20000}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={onKey}
            aria-invalid={error ? true : undefined}
            placeholder="Describe the product. Markdown: **bold**, *italic*, ## headings, - lists, [links](https://...)"
            className="font-mono text-[13px]"
          />
        )}
        {tab !== "write" && preview}
      </div>
      <p className="mt-1 text-xs text-muted">{words} words - {value.length}/20000 characters</p>
    </div>
  );
}
