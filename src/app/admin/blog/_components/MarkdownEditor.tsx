"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { cn, Button } from "@/components/ui";
import { AiSparkle, useAi } from "@/components/ai";
import { ToneSelect } from "./BlogAi";
import { MarkdownBody } from "@/lib/blog/render";
import { readingMinutes, wordCount } from "@/lib/blog/seo";
import { MediaPicker } from "@/components/admin/page-editor/lazy-media";

type Edit = { value: string; start: number; end: number };
type Mode = "write" | "split" | "preview";
type Rewrite = "improve" | "shorten" | "expand" | "simplify" | "friendlier" | "fix_grammar";
const REWRITE_LABELS: Record<Rewrite, string> = {
  improve: "Improve",
  shorten: "Shorten",
  expand: "Expand",
  simplify: "Simplify",
  friendlier: "Change tone",
  fix_grammar: "Fix grammar",
};

const MODES: { id: Mode; label: string }[] = [
  { id: "write", label: "Write" },
  { id: "split", label: "Split" },
  { id: "preview", label: "Preview" },
];

function wrap(v: string, s: number, e: number, left: string, right = left, ph = "text"): Edit {
  const sel = v.slice(s, e) || ph;
  const out = v.slice(0, s) + left + sel + right + v.slice(e);
  return { value: out, start: s + left.length, end: s + left.length + sel.length };
}

/** Prefix every selected line (or toggle off when all already have it). */
function prefixLines(v: string, s: number, e: number, prefix: (i: number) => string, test: RegExp): Edit {
  const ls = v.lastIndexOf("\n", s - 1) + 1;
  let le = v.indexOf("\n", e);
  if (le === -1) le = v.length;
  const lines = v.slice(ls, le).split("\n");
  const allHave = lines.every((l) => test.test(l));
  const next = lines.map((l, i) => (allHave ? l.replace(test, "") : prefix(i) + l.replace(test, ""))).join("\n");
  return { value: v.slice(0, ls) + next + v.slice(le), start: ls, end: ls + next.length };
}

function heading(v: string, s: number, e: number, level: number): Edit {
  const ls = v.lastIndexOf("\n", s - 1) + 1;
  let le = v.indexOf("\n", s);
  if (le === -1) le = v.length;
  const line = v.slice(ls, le).replace(/^#{1,6}\s+/, "");
  const next = `${"#".repeat(level)} ${line || "Heading"}`;
  void e;
  return { value: v.slice(0, ls) + next + v.slice(le), start: ls + level + 1, end: ls + next.length };
}

const Icon = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);

export default function MarkdownEditor({
  id,
  name,
  value,
  onChange,
  error,
  aiEnabled = false,
  onExcerpt,
  currentExcerpt = "",
}: {
  id: string;
  name: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  aiEnabled?: boolean;
  onExcerpt?: (excerpt: string) => void;
  currentExcerpt?: string;
}) {
  const ta = useRef<HTMLTextAreaElement>(null);
  const pending = useRef<{ start: number; end: number } | null>(null);
  const [mode, setMode] = useState<Mode>("write");
  const [picking, setPicking] = useState(false);
  const words = wordCount(value);
  const [aiOpen, setAiOpen] = useState(false);
  const [sel, setSel] = useState({ start: 0, end: 0 });
  const [tone, setTone] = useState<"professional" | "friendly" | "luxury" | "playful">("professional");
  const [last, setLast] = useState<{ kind: string; rewrite?: Rewrite } | null>(null);
  const rewriteAi = useAi("blog.rewrite");
  const continueAi = useAi("blog.continue");
  const summaryAi = useAi("blog.excerpt");
  const wrapRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  // The text the current AI request was made against; Apply is blocked once the body no longer matches.
  const [base, setBase] = useState<string | null>(null);
  const stale = base !== null && base !== value;
  const busy = rewriteAi.pending || continueAi.pending || summaryAi.pending;
  const aiError = rewriteAi.error || continueAi.error || summaryAi.error;
  const selected = value.slice(sel.start, sel.end);

  const closeAi = () => {
    setAiOpen(false);
    wrapRef.current?.querySelector("button")?.focus();
  };
  useEffect(() => {
    if (aiOpen) dialogRef.current?.focus();
  }, [aiOpen]);
  useEffect(() => {
    if (!aiOpen) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setAiOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [aiOpen]);

  const openAi = () => {
    setBase(null);
    const el = ta.current;
    if (el) setSel({ start: el.selectionStart, end: el.selectionEnd });
    rewriteAi.reset();
    continueAi.reset();
    summaryAi.reset();
    setLast(null);
    setAiOpen(true);
  };
  const doRewrite = (instruction: Rewrite) => {
    setLast({ kind: "rewrite", rewrite: instruction });
    setBase(value);
    continueAi.reset();
    summaryAi.reset();
    void rewriteAi.run({ instruction, text: selected.slice(0, 6000), tone });
  };
  const doContinue = () => {
    setLast({ kind: "continue" });
    setBase(value);
    rewriteAi.reset();
    summaryAi.reset();
    void continueAi.run({ content: value.slice(0, sel.end).slice(-8000), tone });
  };
  const doSummary = () => {
    setLast({ kind: "summary" });
    setBase(value);
    rewriteAi.reset();
    continueAi.reset();
    void summaryAi.run({ title: "", content: (selected || value).slice(0, 12_000), tone });
  };
  const rerun = () => {
    if (last?.kind === "rewrite" && last.rewrite) doRewrite(last.rewrite);
    else if (last?.kind === "continue") doContinue();
    else if (last?.kind === "summary") doSummary();
  };
  const result =
    last?.kind === "rewrite" ? rewriteAi.data?.text : last?.kind === "continue" ? continueAi.data?.text : last?.kind === "summary" ? summaryAi.data?.excerpt : undefined;
  const applyResult = () => {
    if (!result || stale) return;
    if (last?.kind === "summary") {
      if (currentExcerpt.trim() && !window.confirm("Replace the existing excerpt?")) return;
      onExcerpt?.(result);
    } else if (last?.kind === "rewrite") {
      pending.current = { start: sel.start, end: sel.start + result.length };
      onChange(value.slice(0, sel.start) + result + value.slice(sel.end));
    } else {
      const ins = `${sel.end > 0 && value[sel.end - 1] !== "\n" ? "\n\n" : ""}${result}\n`;
      pending.current = { start: sel.end + ins.length, end: sel.end + ins.length };
      onChange(value.slice(0, sel.end) + ins + value.slice(sel.end));
    }
    closeAi();
  };

  useLayoutEffect(() => {
    const p = pending.current;
    if (p && ta.current) {
      ta.current.focus();
      ta.current.setSelectionRange(p.start, p.end);
      pending.current = null;
    }
  }, [value]);

  const run = (fn: (v: string, s: number, e: number) => Edit) => {
    const el = ta.current;
    if (!el) return;
    const r = fn(el.value, el.selectionStart, el.selectionEnd);
    pending.current = { start: r.start, end: r.end };
    onChange(r.value);
    if (r.value === el.value) {
      el.focus();
      el.setSelectionRange(r.start, r.end);
    }
  };

  const link = () =>
    run((v, s, e) => {
      const sel = v.slice(s, e) || "link text";
      const out = `${v.slice(0, s)}[${sel}](https://)${v.slice(e)}`;
      const urlStart = s + sel.length + 3;
      return { value: out, start: urlStart, end: urlStart + 8 };
    });

  const tools: { label: string; icon: React.ReactNode; title: string }[] = [
        { label: "H2", icon: <span className="text-xs font-bold">H2</span>, title: "Heading 2" },
        { label: "H3", icon: <span className="text-xs font-bold">H3</span>, title: "Heading 3" },
        { label: "Bold", icon: <Icon d="M6 4h8a4 4 0 010 8H6zM6 12h9a4 4 0 010 8H6z" />, title: "Bold (Ctrl+B)" },
        { label: "Italic", icon: <Icon d="M19 4h-9M14 20H5M15 4L9 20" />, title: "Italic (Ctrl+I)" },
        { label: "Link", icon: <Icon d="M10 13a5 5 0 007 0l3-3a5 5 0 00-7-7l-1 1M14 11a5 5 0 00-7 0l-3 3a5 5 0 007 7l1-1" />, title: "Link (Ctrl+K)" },
        { label: "Image from media library", icon: <Icon d="M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 6M9 9h.01" />, title: "Insert image" },
        { label: "Bulleted list", icon: <Icon d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" />, title: "Bulleted list" },
        { label: "Numbered list", icon: <Icon d="M10 6h11M10 12h11M10 18h11M4 5h1v4M4 15h2l-2 3h2" />, title: "Numbered list" },
        { label: "Quote", icon: <Icon d="M4 6v12M9 8h11M9 12h11M9 16h7" />, title: "Quote" },
        { label: "Code", icon: <Icon d="M16 18l6-6-6-6M8 6l-6 6 6 6" />, title: "Code" },
        { label: "Divider", icon: <Icon d="M4 12h16" />, title: "Divider" },
  ];

  const onTool = (label: string) => {
    switch (label) {
      case "H2":
        return (() => run((v, s, e) => heading(v, s, e, 1)))();
      case "H3":
        return (() => run((v, s, e) => heading(v, s, e, 2)))();
      case "Bold":
        return (() => run((v, s, e) => wrap(v, s, e, "**")))();
      case "Italic":
        return (() => run((v, s, e) => wrap(v, s, e, "*")))();
      case "Link":
        return (link)();
      case "Image from media library":
        return (() => setPicking(true))();
      case "Bulleted list":
        return (() => run((v, s, e) => prefixLines(v, s, e, () => "- ", /^\s*[-*]\s+/)))();
      case "Numbered list":
        return (() => run((v, s, e) => prefixLines(v, s, e, (i) => `${i + 1}. `, /^\s*\d+[.)]\s+/)))();
      case "Quote":
        return (() => run((v, s, e) => prefixLines(v, s, e, () => "> ", /^>\s?/)))();
      case "Code":
        return (() => run((v, s, e) => wrap(v, s, e, "`", "`", "code")))();
      case "Divider":
        return (() => run((v, s) => ({ value: `${v.slice(0, s)}\n\n---\n\n${v.slice(s)}`, start: s + 7, end: s + 7 })))();
    }
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === "b") {
      e.preventDefault();
      run((v, s, en) => wrap(v, s, en, "**"));
    } else if (k === "i") {
      e.preventDefault();
      run((v, s, en) => wrap(v, s, en, "*"));
    } else if (k === "k") {
      e.preventDefault();
      link();
    }
  };

  const showWrite = mode !== "preview";
  const showPreview = mode !== "write";

  return (
    <div className={cn("overflow-hidden rounded-xl border bg-surface", error ? "border-danger" : "border-border")}>
      <input type="hidden" name={name} value={value} />
      <div className="flex flex-wrap items-center gap-1 border-b border-border bg-surface-muted px-2 py-1.5">
        <div role="toolbar" aria-label="Formatting" className="flex flex-wrap items-center gap-0.5">
          {tools.map((t) => (
            <button
              key={t.label}
              type="button"
              title={t.title}
              aria-label={t.label}
              onClick={() => onTool(t.label)}
              disabled={mode === "preview"}
              className="inline-flex h-8 min-w-8 items-center justify-center rounded-md px-1.5 text-muted hover:bg-surface hover:text-text focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-40"
            >
              {t.icon}
            </button>
          ))}
        </div>
        <div ref={wrapRef} className="relative ml-1">
          <AiSparkle enabled={aiEnabled} label="Write with AI" onClick={openAi} disabled={mode === "preview"} />
          {aiOpen && aiEnabled && (
            <div
              role="dialog"
              aria-label="Write with AI"
              ref={dialogRef}
              tabIndex={-1}
              onKeyDown={(e) => e.key === "Escape" && closeAi()}
              className="absolute left-0 top-full z-30 mt-2 w-[min(24rem,88vw)] rounded-xl border border-border bg-surface p-3 shadow-lg outline-none"
            >
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="text-[13px] font-semibold text-text">Write with AI</p>
                <div className="flex items-center gap-1">
                  <ToneSelect value={tone} onChange={setTone} />
                  <button type="button" aria-label="Close" onClick={closeAi} className="rounded px-1.5 text-lg leading-none text-muted hover:text-text">x</button>
                </div>
              </div>
              <p className="mb-2 text-xs text-muted">
                {selected.trim() ? `Selection: ${selected.length.toLocaleString("en-IN")} characters` : "Select text to rewrite it, or continue from the cursor."}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {(Object.keys(REWRITE_LABELS) as Rewrite[]).map((k) => (
                  <Button key={k} size="sm" variant="secondary" disabled={busy || !selected.trim()} onClick={() => doRewrite(k)}>
                    {REWRITE_LABELS[k]}
                  </Button>
                ))}
                <Button size="sm" variant="secondary" disabled={busy || !value.slice(0, sel.end).trim()} onClick={doContinue}>Continue writing</Button>
                <Button size="sm" variant="secondary" disabled={busy || !value.trim() || !onExcerpt} onClick={doSummary}>Summarize to excerpt</Button>
              </div>
              <div aria-live="polite" className="mt-2">
                {busy && <p className="text-sm text-muted">Thinking...</p>}
                {aiError && !busy && <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{aiError}</p>}
                {result && !busy && (
                  <div className="rounded-lg border border-border bg-surface-muted p-2.5">
                    <p className="max-h-52 overflow-auto whitespace-pre-wrap break-words text-sm text-text">{result}</p>
                    {stale && <p role="alert" className="mt-2 text-xs text-danger">The text changed since this was generated. Regenerate to apply it.</p>}
                    <div className="mt-2 flex gap-1.5">
                      <Button size="sm" onClick={applyResult} disabled={stale}>{last?.kind === "rewrite" ? "Replace selection" : last?.kind === "summary" ? "Set excerpt" : "Insert"}</Button>
                      <Button size="sm" variant="ghost" onClick={rerun}>Regenerate</Button>
                      <Button size="sm" variant="ghost" onClick={closeAi}>Discard</Button>
                    </div>
                  </div>
                )}
              </div>
              <p className="mt-2 border-t border-border pt-2 text-xs text-muted">AI can be wrong. Review before applying.</p>
            </div>
          )}
        </div>
        <div role="group" aria-label="Editor view" className="ml-auto inline-flex rounded-lg border border-border bg-surface p-0.5">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              aria-pressed={mode === m.id}
              onClick={() => setMode(m.id)}
              className={cn(
                "rounded-md px-2.5 py-1 text-xs font-medium focus-visible:outline-2 focus-visible:outline-ring",
                mode === m.id ? "bg-accent text-accent-foreground" : "text-muted hover:text-text",
                m.id === "split" && "hidden md:inline-block",
              )}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      <div className={cn("grid", showWrite && showPreview && "md:grid-cols-2 md:divide-x md:divide-border")}>
        {showWrite && (
          <textarea
            id={id}
            ref={ta}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={onKeyDown}
            spellCheck
            aria-label="Post body (Markdown)"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-err` : undefined}
            placeholder="Start writing. Markdown: # headings, **bold**, *italic*, [link](url), - lists, ![alt](image-url)."
            className="block h-[28rem] w-full resize-y bg-surface p-4 font-mono text-sm leading-relaxed text-text outline-none placeholder:text-muted/70 focus-visible:bg-surface"
          />
        )}
        {showPreview && (
          <div className="h-[28rem] overflow-auto bg-surface p-4 text-text" role="region" aria-label="Preview">
            {value.trim() ? <MarkdownBody source={value} /> : <p className="text-sm text-muted">Nothing to preview yet.</p>}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-surface-muted px-3 py-1.5 text-xs text-muted">
        <span>{words.toLocaleString("en-IN")} words · {readingMinutes(value)} min read · {value.length.toLocaleString("en-IN")} chars</span>
        <span className="hidden sm:inline">Ctrl+B bold · Ctrl+I italic · Ctrl+K link · Ctrl+S save</span>
      </div>
      {error && (
        <p id={`${id}-err`} role="alert" className="border-t border-danger/30 bg-danger-soft px-3 py-1.5 text-[13px] text-danger">{error}</p>
      )}

      {picking && (
        <MediaPicker
          title="Insert image"
          onClose={() => setPicking(false)}
          onSelect={(items) => {
            const md = items.map((i) => `![${i.alt.replace(/[\]\n]/g, " ")}](${i.url})`).join("\n\n");
            run((v, s) => {
              const ins = `${s > 0 && v[s - 1] !== "\n" ? "\n\n" : ""}${md}\n\n`;
              return { value: v.slice(0, s) + ins + v.slice(s), start: s + ins.length, end: s + ins.length };
            });
          }}
        />
      )}
    </div>
  );
}
