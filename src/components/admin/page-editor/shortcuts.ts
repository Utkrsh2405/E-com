export type ShortcutHandlers = {
  /** False while a modal dialog is open or the editor is in preview: block shortcuts are ignored. */
  enabled: () => boolean;
  save: () => void;
  undo: () => void;
  redo: () => void;
  copy: () => void;
  cut: () => void;
  duplicate: () => void;
  remove: () => void;
  escape: () => void;
  move: (delta: -1 | 1) => void;
  outdent: () => void;
  indent: () => void;
  paste: (text: string | null) => boolean;
};

export function isTypingTarget(t: EventTarget | null): boolean {
  const el = t as HTMLElement | null;
  if (!el || typeof el.tagName !== "string") return false;
  return el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable;
}

/** Wire the editor keyboard shortcuts to a document (the admin page AND the canvas iframe). Returns a detach function. */
export function attachShortcuts(doc: Document, get: () => ShortcutHandlers): () => void {
  const onKey = (e: KeyboardEvent) => {
    const h = get();
    const mod = e.metaKey || e.ctrlKey;
    const k = e.key.toLowerCase();
    const typing = isTypingTarget(e.target);

    if (mod && k === "s") {
      e.preventDefault();
      h.save();
      return;
    }
    if (typing || !h.enabled()) return;

    if (mod && !e.altKey) {
      const hasTextSelection = !!doc.getSelection?.()?.toString();
      if (k === "z") {
        e.preventDefault();
        if (e.shiftKey) h.redo();
        else h.undo();
      } else if (k === "y") {
        e.preventDefault();
        h.redo();
      } else if (k === "c" && !hasTextSelection) {
        e.preventDefault();
        h.copy();
      } else if (k === "x" && !hasTextSelection) {
        e.preventDefault();
        h.cut();
      } else if (k === "d") {
        e.preventDefault();
        h.duplicate();
      }
      return;
    }
    if (e.altKey && !mod && !e.shiftKey) {
      const act = e.key === "ArrowUp" ? () => h.move(-1) : e.key === "ArrowDown" ? () => h.move(1) : e.key === "ArrowLeft" ? h.outdent : e.key === "ArrowRight" ? h.indent : null;
      if (act) {
        e.preventDefault();
        act();
      }
      return;
    }
    if (mod || e.altKey) return;
    if (e.key === "Delete" || e.key === "Backspace") {
      // Only when focus is not on an interactive control (buttons keep their own Backspace-free semantics).
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "BUTTON" || t.tagName === "A") && t.closest("[data-keep-keys]")) return;
      e.preventDefault();
      h.remove();
    } else if (e.key === "Escape") {
      h.escape();
    }
  };
  const onPaste = (e: ClipboardEvent) => {
    if (isTypingTarget(e.target)) return;
    const h = get();
    if (!h.enabled()) return;
    if (h.paste(e.clipboardData?.getData("text/plain") ?? null)) e.preventDefault();
  };
  doc.addEventListener("keydown", onKey);
  doc.addEventListener("paste", onPaste);
  return () => {
    doc.removeEventListener("keydown", onKey);
    doc.removeEventListener("paste", onPaste);
  };
}
