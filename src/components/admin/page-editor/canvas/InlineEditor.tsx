"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { applyMarkdown, type MdTool } from "../fields/inline-markdown";

export type InlineSession = {
  blockId: string;
  field: string;
  value: string;
  max: number;
  multiline: boolean;
  required: boolean;
  /** Markdown field: shows the Bold / Italic / Link mini toolbar (inserts markdown syntax, never HTML). */
  markdown?: boolean;
  /** Box relative to the canvas root. */
  box: { left: number; top: number; width: number; height: number };
  style: CSSProperties;
  /** The original element: hidden while editing, restored on finish. */
  target: HTMLElement;
};

/** Collect the typographic styles of the element being edited so the overlay looks identical to it. */
export function captureStyle(el: HTMLElement): CSSProperties {
  const cs = (el.ownerDocument.defaultView ?? window).getComputedStyle(el);
  const bg = cs.backgroundColor;
  const transparent = !bg || bg === "transparent" || /rgba\(.*,\s*0\)$/.test(bg);
  return {
    fontFamily: cs.fontFamily,
    fontSize: cs.fontSize,
    fontWeight: cs.fontWeight,
    fontStyle: cs.fontStyle,
    lineHeight: cs.lineHeight,
    letterSpacing: cs.letterSpacing,
    textAlign: cs.textAlign as CSSProperties["textAlign"],
    textTransform: cs.textTransform as CSSProperties["textTransform"],
    color: cs.color,
    padding: cs.padding,
    borderRadius: cs.borderRadius,
    background: transparent ? "transparent" : bg,
  };
}

/** Hides the original element, fills + focuses + selects the editor. Returns the cleanup that restores the original. */
function mountEditor(el: HTMLElement, target: HTMLElement, value: string): () => void {
  const prevVis = target.style.visibility;
  target.style.visibility = "hidden";
  el.textContent = value;
  el.focus();
  const doc = el.ownerDocument;
  const range = doc.createRange();
  range.selectNodeContents(el);
  const s = doc.defaultView?.getSelection();
  s?.removeAllRanges();
  s?.addRange(range);
  return () => {
    target.style.visibility = prevVis;
  };
}

type Props = {
  session: InlineSession;
  onCommit: (blockId: string, field: string, value: string) => void;
  onClose: () => void;
};

/**
 * Plain-text in-place editor over a text element. Enter commits, Esc cancels, blur commits. Pasted content is inserted
 * as plain text only; the committed value is the element's text (no markup ever reaches the block props).
 */
export function InlineEditor({ session, onCommit, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const done = useRef(false);

  useEffect(() => (ref.current ? mountEditor(ref.current, session.target, session.value) : undefined), [session]);

  const finish = (commit: boolean) => {
    if (done.current) return;
    done.current = true;
    if (commit) {
      let text = (ref.current?.innerText ?? "").replace(/\r/g, "").replace(/\n+$/, "");
      if (!session.multiline) text = text.replace(/\s*\n+\s*/g, " ");
      text = text.slice(0, session.max);
      if (text !== session.value && !(session.required && !text.trim())) onCommit(session.blockId, session.field, text);
    }
    onClose();
  };

  const tool = (t: MdTool) => {
    const el = ref.current;
    if (!el) return;
    const sel = el.ownerDocument.defaultView?.getSelection();
    const text = el.innerText.split("\r").join("");
    let s0 = text.length;
    let e0 = text.length;
    if (sel && sel.rangeCount && el.contains(sel.anchorNode)) {
      const r = sel.getRangeAt(0);
      const pre = el.ownerDocument.createRange();
      pre.selectNodeContents(el);
      pre.setEnd(r.startContainer, r.startOffset);
      s0 = pre.toString().length;
      e0 = s0 + r.toString().length;
    }
    const out = applyMarkdown(t, text, s0, e0, session.max);
    if (!out) return;
    el.textContent = out.text;
    const node = el.firstChild;
    if (node && sel) {
      const range = el.ownerDocument.createRange();
      range.setStart(node, Math.min(out.start, out.text.length));
      range.setEnd(node, Math.min(out.end, out.text.length));
      sel.removeAllRanges();
      sel.addRange(range);
    }
    el.focus();
  };

  return (
    <>
    {session.markdown && (
      <div
        role="toolbar"
        aria-label="Text formatting"
        onMouseDown={(e) => e.preventDefault()}
        style={{ position: "absolute", left: session.box.left, top: Math.max(4, session.box.top - 44), zIndex: 10001, display: "flex", gap: 2, padding: 4, background: "#111827", borderRadius: 8, boxShadow: "0 4px 14px rgba(0,0,0,.25)" }}
      >
        {([["bold", "Bold", "B"], ["italic", "Italic", "I"], ["link", "Link", "Link"]] as const).map(([id, label, glyph]) => (
          <button key={id} type="button" title={label} aria-label={label} onClick={() => tool(id)} style={{ minWidth: 28, height: 28, padding: "0 8px", border: 0, borderRadius: 6, background: "transparent", color: "#fff", font: `${id === "bold" ? 800 : 600} 13px/1 system-ui,sans-serif`, fontStyle: id === "italic" ? "italic" : "normal", cursor: "pointer" }}>
            {glyph}
          </button>
        ))}
      </div>
    )}
    <div
      ref={ref}
      role="textbox"
      aria-label="Edit text"
      aria-multiline={session.multiline}
      contentEditable="plaintext-only"
      suppressContentEditableWarning
      spellCheck
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape") {
          e.preventDefault();
          finish(false);
        } else if (e.key === "Enter" && !(session.multiline && e.shiftKey)) {
          e.preventDefault();
          finish(true);
        }
      }}
      onPaste={(e) => {
        e.preventDefault();
        const text = e.clipboardData.getData("text/plain");
        e.currentTarget.ownerDocument.execCommand("insertText", false, session.multiline ? text : text.replace(/\s*\n+\s*/g, " "));
      }}
      onBlur={() => finish(true)}
      onDragStart={(e) => e.preventDefault()}
      style={{
        position: "absolute",
        left: session.box.left,
        top: session.box.top,
        minWidth: session.box.width,
        minHeight: session.box.height,
        maxWidth: "100%",
        boxSizing: "border-box",
        outline: "2px solid #4f46e5",
        outlineOffset: 2,
        caretColor: "#4f46e5",
        boxShadow: "0 0 0 6px rgba(79,70,229,.12)",
        whiteSpace: "pre-wrap",
        overflowWrap: "anywhere",
        pointerEvents: "auto",
        zIndex: 10000,
        cursor: "text",
        ...session.style,
      }}
    />
    </>
  );
}

const HINT_KEY = "pe-inline-hint-seen";
/** True until the person has seen the "Click to edit text" hint once (per browser). */
export function shouldShowInlineHint(): boolean {
  try {
    return window.localStorage.getItem(HINT_KEY) !== "1";
  } catch {
    return false;
  }
}
export function markInlineHintSeen(): void {
  try {
    window.localStorage.setItem(HINT_KEY, "1");
  } catch {
    /* storage unavailable: the hint simply shows again next time */
  }
}

/** Small tooltip shown once near an editable text. Render it with the hovered element box; it hides itself after a few seconds. */
export function InlineHint({ box, onSeen }: { box: { left: number; top: number; width: number }; onSeen?: () => void }) {
  const [show, setShow] = useState(true);
  useEffect(() => {
    markInlineHintSeen();
    const t = setTimeout(() => {
      setShow(false);
      onSeen?.();
    }, 3500);
    return () => clearTimeout(t);
  }, [onSeen]);
  if (!show) return null;
  return (
    <div role="status" style={{ position: "absolute", left: box.left + box.width / 2, top: Math.max(4, box.top - 34), transform: "translateX(-50%)", zIndex: 10002, background: "#111827", color: "#fff", font: "600 12px/1 system-ui,sans-serif", padding: "7px 10px", borderRadius: 6, whiteSpace: "nowrap", pointerEvents: "none" }}>
      Click to edit text
    </div>
  );
}
