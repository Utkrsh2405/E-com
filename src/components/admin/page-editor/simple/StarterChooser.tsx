"use client";

import { useMemo, useState } from "react";
import { STARTERS, type Starter } from "@/components/blocks/starters";
import { Button, cn } from "@/components/ui";
import type { ThemeSettings } from "@/lib/pages/theme-shared";
import { PreviewModal } from "./BlocksPreview";
import { Overlay } from "./Overlay";

const NICHES: { id: Starter["niche"] | "all"; label: string }[] = [
  { id: "all", label: "All" },
  { id: "fashion", label: "Fashion" },
  { id: "electronics", label: "Electronics" },
  { id: "beauty", label: "Beauty" },
  { id: "food", label: "Food" },
  { id: "home", label: "Home" },
  { id: "minimal", label: "Minimal" },
  { id: "general", label: "General" },
];

type Props = {
  kind: "home" | "page";
  hasContent: boolean;
  theme?: ThemeSettings;
  /** Applies the starter (server action + reload). Resolves with an error message or null. */
  onUse: (starterId: string) => Promise<string | null>;
  onBlank: () => void;
  onClose: () => void;
};

/** Full-screen "Pick a starting point". Confirms before replacing existing content. */
export function StarterChooser({ kind, hasContent, theme, onUse, onBlank, onClose }: Props) {
  const [niche, setNiche] = useState<Starter["niche"] | "all">("all");
  const [previewing, setPreviewing] = useState<Starter | null>(null);
  const [confirm, setConfirm] = useState<Starter | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const list = useMemo(() => STARTERS.filter((s) => s.kind === kind && (niche === "all" || s.niche === niche)), [kind, niche]);
  const previewBlocks = useMemo(() => (previewing ? previewing.build() : []), [previewing]);

  const apply = async (s: Starter) => {
    setBusy(true);
    setErr(null);
    const e = await onUse(s.id);
    setBusy(false);
    if (e) {
      setErr(e);
      setConfirm(null);
    }
  };
  const choose = (s: Starter) => (hasContent ? setConfirm(s) : void apply(s));

  return (
    <>
      <Overlay
        title="Pick a starting point"
        variant="full"
        onClose={onClose}
        footer={
          <>
            <span className="mr-auto text-sm text-muted">Not sure? You can change everything later.</span>
            <Button variant="secondary" onClick={onBlank}>
              Start blank
            </Button>
          </>
        }
      >
        <div className="mx-auto max-w-6xl space-y-4 p-4">
          <div role="group" aria-label="Filter by kind of shop" className="flex flex-wrap gap-2">
            {NICHES.map((n) => (
              <button
                key={n.id}
                type="button"
                aria-pressed={niche === n.id}
                onClick={() => setNiche(n.id)}
                className={cn("rounded-full border border-border px-4 py-1.5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring", niche === n.id && "border-accent bg-accent-soft")}
              >
                {n.label}
              </button>
            ))}
          </div>
          {err && (
            <p role="alert" className="rounded-lg border border-danger/40 bg-danger-soft p-3 text-sm text-danger">
              {err}
            </p>
          )}
          {list.length === 0 && <p className="py-10 text-center text-muted">No designs here yet. Try another filter, or start blank.</p>}
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {list.map((s) => (
              <li key={s.id} className="flex flex-col overflow-hidden rounded-xl border border-border bg-surface">
                <div aria-hidden="true" className="h-24" style={{ background: `linear-gradient(135deg, ${s.accent}, ${s.accent}55)` }} />
                <div className="flex flex-1 flex-col gap-1 p-4">
                  <h3 className="text-base font-semibold text-text">{s.name}</h3>
                  <p className="flex-1 text-sm text-muted">{s.description}</p>
                  <div className="mt-3 flex gap-2">
                    <Button variant="secondary" onClick={() => setPreviewing(s)}>
                      Preview
                    </Button>
                    <Button variant="primary" disabled={busy} onClick={() => choose(s)}>
                      Use this design
                    </Button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </Overlay>
      {previewing && (
        <PreviewModal
          title={`Preview: ${previewing.name}`}
          blocks={previewBlocks}
          theme={theme}
          onClose={() => setPreviewing(null)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setPreviewing(null)}>
                Close
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  const s = previewing;
                  setPreviewing(null);
                  choose(s);
                }}
              >
                Use this design
              </Button>
            </>
          }
        />
      )}
      {confirm && (
        <Overlay
          title="Replace what is on the page?"
          z={130}
          size="max-w-md"
          onClose={() => setConfirm(null)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setConfirm(null)}>
                Cancel
              </Button>
              <Button variant="primary" loading={busy} onClick={() => void apply(confirm)}>
                Yes, use this design
              </Button>
            </>
          }
        >
          <p className="p-4 text-sm text-text">This replaces what is on the page. You can undo or restore the previous version.</p>
        </Overlay>
      )}
    </>
  );
}
