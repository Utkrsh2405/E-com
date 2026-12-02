"use client";

import { useState, type ReactNode } from "react";
import { Markdown } from "@/components/blocks/markdown";
import { Button, Spinner, cn } from "@/components/ui";
import { SparkleIcon } from "./AiSparkle";

type Props = {
  title?: string;
  /** Rendered with the project's safe markdown renderer (never raw HTML). */
  markdown?: string;
  /** Rendered as plain text. */
  text?: string;
  loading?: boolean;
  error?: string | null;
  onInsert?: (s: string) => void;
  insertLabel?: string;
  onRegenerate?: () => void;
  onClose?: () => void;
  children?: ReactNode;
  className?: string;
};

/** Panel for longer AI output (outlines, insights, rewrites). Insert/Copy are explicit user actions. */
export function AiPanel({ title = "AI draft", markdown, text, loading, error, onInsert, insertLabel = "Insert", onRegenerate, onClose, children, className }: Props) {
  const [copied, setCopied] = useState(false);
  const body = markdown ?? text ?? "";
  async function copy() {
    try {
      await navigator.clipboard.writeText(body);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard unavailable */
    }
  }
  return (
    <section aria-label={title} className={cn("rounded-xl border border-accent/30 bg-surface", className)}>
      <header className="flex items-center justify-between gap-2 border-b border-border px-4 py-2.5">
        <h3 className="flex items-center gap-1.5 text-[13px] font-semibold text-text">
          <SparkleIcon className="text-accent" /> {title}
        </h3>
        {onClose && (
          <button type="button" onClick={onClose} aria-label="Close" className="rounded px-1.5 text-lg leading-none text-muted hover:text-text focus-visible:outline-2 focus-visible:outline-ring">
            x
          </button>
        )}
      </header>
      <div className="px-4 py-3 text-sm" aria-live="polite">
        {loading && (
          <p className="flex items-center gap-2 text-muted">
            <Spinner /> Thinking...
          </p>
        )}
        {error && !loading && <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-danger">{error}</p>}
        {!loading && !error && markdown !== undefined && <Markdown source={markdown} className="space-y-3 text-sm text-text" />}
        {!loading && !error && markdown === undefined && text !== undefined && <p className="whitespace-pre-wrap break-words text-text">{text}</p>}
        {!loading && !error && children}
      </div>
      <footer className="flex flex-wrap items-center gap-2 border-t border-border px-4 py-2.5">
        {onInsert && body && (
          <Button size="sm" onClick={() => onInsert(body)} disabled={loading}>
            {insertLabel}
          </Button>
        )}
        {body && (
          <Button size="sm" variant="ghost" onClick={copy}>
            {copied ? "Copied" : "Copy"}
          </Button>
        )}
        {onRegenerate && (
          <Button size="sm" variant="secondary" onClick={onRegenerate} disabled={loading}>
            Regenerate
          </Button>
        )}
        <span className="ml-auto text-xs text-muted">AI can be wrong. Review before using.</span>
      </footer>
    </section>
  );
}
