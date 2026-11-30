"use client";

import { useCallback, useEffect, useState } from "react";
import type { Block } from "@/components/blocks/tree";
import { Button } from "@/components/ui";
import type { RevisionMeta } from "@/lib/pages/revisions";
import { getRevisionBlocks, listRevisions, restoreRevision } from "@/lib/pages/revision-actions";
import type { ThemeSettings } from "@/lib/pages/theme-shared";
import { PreviewModal } from "./BlocksPreview";
import { timeAgo } from "./diff";
import { Overlay } from "./Overlay";
import { reloadEditor } from "./reload";

const KIND_LABEL: Record<RevisionMeta["kind"], string> = {
  publish: "Published",
  save: "Saved",
  "before-restore": "Kept before a restore",
  starter: "Design applied",
};

type Props = {
  pageId: string;
  theme?: ThemeSettings;
  onClose: () => void;
  /** Saves unsaved edits first so nothing is lost; resolves when done. */
  beforeRestore: () => Promise<void>;
  onToast: (t: { kind: "ok" | "err" | "info"; text: string }) => void;
};

export function HistoryDrawer({ pageId, theme, onClose, beforeRestore, onToast }: Props) {
  const [items, setItems] = useState<RevisionMeta[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ title: string; blocks: Block[] } | null>(null);
  const [confirm, setConfirm] = useState<RevisionMeta | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    listRevisions(pageId)
      .then((r) => alive && setItems(r))
      .catch(() => alive && setError("Could not load earlier versions."));
    return () => {
      alive = false;
    };
  }, [pageId]);

  const show = useCallback(
    async (r: RevisionMeta) => {
      try {
        const b = await getRevisionBlocks(pageId, r.id);
        if (!b) return onToast({ kind: "err", text: "That version is no longer available." });
        setPreview({ title: `Version from ${timeAgo(r.at)}`, blocks: b });
      } catch {
        onToast({ kind: "err", text: "Could not open that version." });
      }
    },
    [pageId, onToast],
  );

  const restore = async (r: RevisionMeta) => {
    setBusy(true);
    try {
      await beforeRestore();
      const res = await restoreRevision(pageId, r.id);
      if (!res.ok) {
        onToast({ kind: "err", text: res.error || "Could not restore that version." });
        setConfirm(null);
        setBusy(false);
        return;
      }
      reloadEditor();
    } catch {
      onToast({ kind: "err", text: "Could not restore that version." });
      setBusy(false);
    }
  };

  return (
    <>
      <Overlay title="Version history" variant="drawer" onClose={onClose}>
        <div className="p-4">
          <p className="mb-3 text-sm text-muted">Every time you publish or save, a version is kept. Restoring one never deletes anything: your current work is kept too.</p>
          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
          {!items && !error && <p className="text-sm text-muted">Loading...</p>}
          {items && !items.length && <p className="text-sm text-muted">No earlier versions yet. They appear after you save or publish.</p>}
          <ul className="space-y-2">
            {items?.map((r) => (
              <li key={r.id} className="rounded-lg border border-border p-3">
                <p className="text-sm font-semibold text-text">
                  <time dateTime={r.at} title={new Date(r.at).toLocaleString()}>
                    {timeAgo(r.at)}
                  </time>{" "}
                  <span className="font-normal text-muted">- {KIND_LABEL[r.kind] ?? r.kind}</span>
                </p>
                <p className="text-[13px] text-muted">
                  {r.byName ? `By ${r.byName}. ` : ""}
                  {r.blockCount} section{r.blockCount === 1 ? "" : "s"}
                  {r.label ? `. ${r.label}` : ""}
                </p>
                <div className="mt-2 flex gap-2">
                  <Button size="sm" variant="secondary" onClick={() => void show(r)}>
                    Preview
                  </Button>
                  <Button size="sm" variant="primary" onClick={() => setConfirm(r)}>
                    Restore this version
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </Overlay>
      {preview && <PreviewModal title={preview.title} blocks={preview.blocks} theme={theme} onClose={() => setPreview(null)} />}
      {confirm && (
        <Overlay
          title="Restore this version?"
          z={130}
          size="max-w-md"
          onClose={() => setConfirm(null)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setConfirm(null)}>
                Cancel
              </Button>
              <Button variant="primary" loading={busy} onClick={() => void restore(confirm)}>
                Yes, restore it
              </Button>
            </>
          }
        >
          <p className="p-4 text-sm">
            This puts the version from {timeAgo(confirm.at)} on your page as a draft. Your current work is saved as a version first, so you can come back to it. Nothing goes live until you publish.
          </p>
        </Overlay>
      )}
    </>
  );
}
