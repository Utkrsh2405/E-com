"use client";

import { useDeferredValue, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type Ref } from "react";
import { backspaceEdit, enterEdit, lineColToPos, pairEdit, posToLineCol, tabEdit, type Edit } from "./editing";
import { HIGHLIGHT_CSS, highlightLines } from "./highlight";
import type { Lang } from "./language";

export type CodeSurfaceHandle = { goTo: (line: number, col?: number) => void; focus: () => void };

type Props = {
  value: string;
  onChange: (v: string) => void;
  lang: Lang;
  fontSize: number;
  wrap: boolean;
  label: string;
  onCursor?: (pos: { line: number; col: number }) => void;
  ref?: Ref<CodeSurfaceHandle>;
};

const PAD = 8;

function applyEdit(ta: HTMLTextAreaElement, ed: Edit) {
  if (ed.text === "" && ed.start === ed.end) {
    ta.setSelectionRange(ed.selStart, ed.selEnd);
    return;
  }
  ta.focus();
  ta.setSelectionRange(ed.start, ed.end);
  // execCommand keeps the browser's native undo stack intact; fall back to a manual edit when unsupported.
  const ok = ed.text === "" ? document.execCommand("delete") : document.execCommand("insertText", false, ed.text);
  if (!ok) {
    ta.setRangeText(ed.text, ed.start, ed.end, "end");
    ta.dispatchEvent(new Event("input", { bubbles: true }));
  }
  ta.setSelectionRange(ed.selStart, ed.selEnd);
}

export function CodeSurface({ value, onChange, lang, fontSize, wrap, label, onCursor, ref }: Props) {
  const taRef = useRef<HTMLTextAreaElement>(null);
  const preRef = useRef<HTMLPreElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);
  const [sb, setSb] = useState({ w: 0, h: 0 });
  const [heights, setHeights] = useState<number[]>([]);
  // Escape then Tab moves focus out of the editor (keyboard-trap escape hatch).
  const escaped = useRef(false);
  const lh = Math.round(fontSize * 1.55);

  const deferred = useDeferredValue(value);
  const lines = useMemo(() => highlightLines(deferred, lang), [deferred, lang]);
  const html = useMemo(() => lines.map((l) => `<div class="fe-l">${l || "&#8203;"}</div>`).join(""), [lines]);
  const lineCount = useMemo(() => {
    let n = 1;
    for (let i = value.indexOf("\n"); i !== -1; i = value.indexOf("\n", i + 1)) n++;
    return n;
  }, [value]);

  useLayoutEffect(() => {
    const ta = taRef.current;
    if (!ta) return;
    const w = ta.offsetWidth - ta.clientWidth;
    const h = ta.offsetHeight - ta.clientHeight;
    setSb((p) => (p.w === w && p.h === h ? p : { w, h }));
    if (wrap && preRef.current) {
      const hs = Array.from(preRef.current.children).map((c) => (c as HTMLElement).offsetHeight);
      setHeights((p) => (p.length === hs.length && p.every((x, i) => x === hs[i]) ? p : hs));
    }
  }, [html, wrap, fontSize, value]);

  const sync = () => {
    const ta = taRef.current;
    if (!ta) return;
    if (preRef.current) {
      preRef.current.scrollTop = ta.scrollTop;
      preRef.current.scrollLeft = ta.scrollLeft;
    }
    if (gutterRef.current) gutterRef.current.scrollTop = ta.scrollTop;
  };

  const report = () => {
    const ta = taRef.current;
    if (ta && onCursor) onCursor(posToLineCol(ta.value, ta.selectionStart));
  };

  useImperativeHandle(ref, () => ({
    focus: () => taRef.current?.focus(),
    goTo: (line, col = 1) => {
      const ta = taRef.current;
      if (!ta) return;
      const pos = lineColToPos(ta.value, line, col);
      ta.focus();
      ta.setSelectionRange(pos, pos);
      const row = preRef.current?.children[Math.max(0, line - 1)] as HTMLElement | undefined;
      const top = row ? row.offsetTop : (line - 1) * lh;
      ta.scrollTop = Math.max(0, top - ta.clientHeight / 3);
      sync();
      report();
    },
  }));

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    const ta = e.currentTarget;
    if (e.key === "Escape") {
      escaped.current = true;
      return;
    }
    if (e.key === "Tab" && escaped.current) {
      escaped.current = false;
      return;
    }
    if (e.key !== "Shift") escaped.current = false;
    if (e.nativeEvent.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
    const { value: v, selectionStart: s, selectionEnd: en } = ta;
    let ed: Edit | null = null;
    if (e.key === "Tab") ed = tabEdit(v, s, en, e.shiftKey);
    else if (e.key === "Enter" && !e.shiftKey) ed = enterEdit(v, s, en);
    else if (e.key === "Backspace") ed = backspaceEdit(v, s, en);
    else if (e.key.length === 1 && "([{\"'`)]}".includes(e.key)) ed = pairEdit(v, s, en, e.key);
    if (!ed) return;
    e.preventDefault();
    applyEdit(ta, ed);
    report();
  };

  const digits = Math.max(3, String(lineCount).length);
  const common = {
    fontSize,
    lineHeight: `${lh}px`,
    tabSize: 2,
    whiteSpace: wrap ? ("pre-wrap" as const) : ("pre" as const),
    overflowWrap: wrap ? ("break-word" as const) : ("normal" as const),
    fontVariantLigatures: "none" as const,
    letterSpacing: 0,
  };

  return (
    <div className="flex h-full min-h-0 overflow-hidden bg-surface font-mono text-text" style={{ ["--fe-lh" as string]: `${lh}px` }}>
      <style>{`${HIGHLIGHT_CSS}.fe-l{min-height:var(--fe-lh)}`}</style>
      <div
        ref={gutterRef}
        aria-hidden="true"
        className="shrink-0 select-none overflow-hidden border-r border-border bg-surface-muted text-right text-muted"
        style={{ ...common, whiteSpace: "pre", width: `${digits + 2}ch`, paddingTop: PAD, paddingBottom: PAD + sb.h + 400, paddingRight: 8 }}
      >
        {Array.from({ length: lineCount }, (_, i) => (
          <div key={i} style={{ height: wrap ? (heights[i] ?? lh) : lh }}>
            {i + 1}
          </div>
        ))}
      </div>
      <div className="relative min-w-0 flex-1">
        <pre
          ref={preRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 m-0 overflow-hidden"
          style={{ ...common, padding: PAD, paddingRight: PAD + sb.w, paddingBottom: PAD + sb.h, fontFamily: "inherit" }}
          dangerouslySetInnerHTML={{ __html: html }}
        />
        <textarea
          ref={taRef}
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            report();
          }}
          onScroll={sync}
          onKeyDown={onKeyDown}
          onKeyUp={report}
          onClick={report}
          onSelect={report}
          aria-label={label}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          wrap={wrap ? "soft" : "off"}
          className="absolute inset-0 block h-full w-full resize-none overflow-auto border-0 bg-transparent text-transparent caret-[var(--text)] outline-none selection:bg-accent/25"
          style={{ ...common, padding: PAD, fontFamily: "inherit" }}
        />
      </div>
    </div>
  );
}
