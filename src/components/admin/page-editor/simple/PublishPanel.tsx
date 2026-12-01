"use client";

import { Button } from "@/components/ui";
import type { ChangeSummary } from "./diff";
import { describeSummary } from "./diff";
import { Overlay } from "./Overlay";

/** Confirmation shown before Publish: "What will change" + a link to the live page. */
export function PublishPanel({
  summary,
  hasPublished,
  liveUrl,
  tipCount,
  problemCount,
  busy,
  onConfirm,
  onClose,
}: {
  summary: ChangeSummary;
  hasPublished: boolean;
  liveUrl: string;
  tipCount: number;
  problemCount: number;
  busy: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const lines = describeSummary(summary, hasPublished);
  return (
    <Overlay
      title="Ready to publish?"
      size="max-w-md"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Not yet
          </Button>
          <Button variant="primary" size="lg" loading={busy} disabled={problemCount > 0} onClick={onConfirm}>
            Publish now
          </Button>
        </>
      }
    >
      <div className="space-y-4 p-4 text-sm">
        <section aria-labelledby="pp-change">
          <h3 id="pp-change" className="mb-1 font-semibold">
            What will change
          </h3>
          <ul className="list-disc space-y-0.5 pl-5">
            {lines.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </section>
        {problemCount > 0 && (
          <p role="alert" className="rounded-lg border border-danger/40 bg-danger-soft p-3 text-danger">
            {problemCount} section{problemCount === 1 ? " has" : "s have"} a problem. Please fix {problemCount === 1 ? "it" : "them"} first (they are marked on your page).
          </p>
        )}
        {tipCount > 0 && problemCount === 0 && <p className="rounded-lg border border-border bg-surface-muted p-3 text-muted">You have {tipCount} tip{tipCount === 1 ? "" : "s"} that could make the page better. You can still publish.</p>}
        {hasPublished && (
          <a href={liveUrl} target="_blank" rel="noopener noreferrer" className="inline-block text-accent underline focus-visible:outline-2 focus-visible:outline-ring">
            View live page (opens in a new tab)
          </a>
        )}
      </div>
    </Overlay>
  );
}

/** Generic yes/no confirmation. */
export function ConfirmDialog({ title, text, confirmLabel, danger, busy, onConfirm, onClose }: { title: string; text: string; confirmLabel: string; danger?: boolean; busy?: boolean; onConfirm: () => void; onClose: () => void }) {
  return (
    <Overlay
      title={title}
      size="max-w-md"
      z={130}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant={danger ? "danger" : "primary"} loading={busy} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p className="p-4 text-sm">{text}</p>
    </Overlay>
  );
}
