"use client";

import { useEffect, useRef, useState } from "react";
import { Button, Spinner, cn } from "@/components/ui";
import { SparkleIcon } from "./AiSparkle";

type Props = {
  open: boolean;
  onClose: () => void;
  title?: string;
  suggestions: string[];
  loading?: boolean;
  error?: string | null;
  onApply: (s: string) => void;
  onRegenerate?: () => void;
  className?: string;
};

/** Floating card listing 1..n plain-text suggestions. Nothing is applied until the user clicks Apply. */
export function AiSuggestPopover({ open, onClose, title = "AI suggestions", suggestions, loading, error, onApply, onRegenerate, className }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState<number | null>(null);

  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });

  // Focus the card once, when it opens (not on every parent render or state change).
  useEffect(() => {
    if (open) ref.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeRef.current();
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) closeRef.current();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
    };
  }, [open]);

  if (!open) return null;

  async function copy(text: string, i: number) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(i);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      /* clipboard unavailable */
    }
  }

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={title}
      tabIndex={-1}
      className={cn("z-30 w-full max-w-md rounded-xl border border-border bg-surface p-3 shadow-lg outline-none", className)}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-[13px] font-semibold text-text">
          <SparkleIcon className="text-accent" /> {title}
        </p>
        <button type="button" onClick={onClose} aria-label="Close suggestions" className="rounded px-1.5 text-lg leading-none text-muted hover:text-text focus-visible:outline-2 focus-visible:outline-ring">
          x
        </button>
      </div>
      <div aria-live="polite">
        {loading && (
          <p className="flex items-center gap-2 py-4 text-sm text-muted">
            <Spinner /> Thinking...
          </p>
        )}
        {error && !loading && <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}
        {!loading && !error && suggestions.length === 0 && <p className="py-3 text-sm text-muted">No suggestions yet.</p>}
        {!loading && !error && (
          <ul className="space-y-2">
            {suggestions.map((s, i) => (
              <li key={i} className="rounded-lg border border-border bg-surface-muted p-2.5">
                <p className="whitespace-pre-wrap break-words text-sm text-text">{s}</p>
                <div className="mt-2 flex gap-1.5">
                  <Button size="sm" variant="primary" onClick={() => onApply(s)}>
                    Apply
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => copy(s, i)}>
                    {copied === i ? "Copied" : "Copy"}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="mt-2 flex items-center justify-between gap-2 border-t border-border pt-2">
        <p className="text-xs text-muted">AI can be wrong. Review before using.</p>
        {onRegenerate && (
          <Button size="sm" variant="secondary" onClick={onRegenerate} disabled={loading}>
            Regenerate
          </Button>
        )}
      </div>
    </div>
  );
}
