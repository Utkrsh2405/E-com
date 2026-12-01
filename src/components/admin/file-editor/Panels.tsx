"use client";

import { useEffect, useState } from "react";
import { Badge, Button, cn } from "@/components/ui";
import type { SyntaxIssue } from "@/lib/file-editor/constants";
import { api, ApiError, type VersionItem } from "./api";
import { DiffStats, DiffView, useDiff } from "./DiffView";

export type PanelId = "changes" | "history" | "problems";

export function PanelTabs({
  active,
  onChange,
  onCollapse,
  problems,
  changes,
}: {
  active: PanelId;
  onChange: (p: PanelId) => void;
  onCollapse: () => void;
  problems: number;
  changes: number;
}) {
  const items: [PanelId, string, number][] = [
    ["changes", "Changes", changes],
    ["history", "History", 0],
    ["problems", "Problems", problems],
  ];
  return (
    <div className="flex items-center border-b border-border bg-surface-muted">
      <div role="tablist" aria-label="Editor panels" className="flex flex-1">
        {items.map(([id, label, n]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={active === id}
            aria-controls="fe-panel-body"
            onClick={() => onChange(id)}
            className={cn(
              "flex items-center gap-1.5 border-b-2 px-3 py-1.5 text-[13px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
              active === id ? "border-accent text-text" : "border-transparent text-muted hover:text-text",
            )}
          >
            {label}
            {n > 0 && <Badge tone={id === "problems" ? "danger" : "info"}>{n}</Badge>}
          </button>
        ))}
      </div>
      <Button size="sm" variant="ghost" onClick={onCollapse} aria-label="Hide panel">
        Hide
      </Button>
    </div>
  );
}

export function ChangesPanel({ saved, content }: { saved: string; content: string }) {
  const { stats } = useDiff(saved, content);
  return (
    <div>
      <p className="border-b border-border px-3 py-1.5 text-xs text-muted">
        Current edits vs last saved version <DiffStats {...stats} />
      </p>
      <DiffView oldText={saved} newText={content} />
    </div>
  );
}

export function ProblemsPanel({ errors, warnings, onJump }: { errors: SyntaxIssue[]; warnings: string[]; onJump: (line: number, col: number) => void }) {
  if (errors.length === 0 && warnings.length === 0) return <p className="p-3 text-sm text-muted">No problems reported. Only syntax is checked on save; type errors are not.</p>;
  return (
    <ul className="divide-y divide-border text-sm">
      {errors.map((e, i) => (
        <li key={`e${i}`}>
          <button type="button" onClick={() => onJump(e.line, e.col)} className="flex w-full items-start gap-2 px-3 py-1.5 text-left hover:bg-surface-muted">
            <Badge tone="danger">Error</Badge>
            <span className="min-w-0 flex-1">{e.message}</span>
            <span className="shrink-0 font-mono text-xs text-muted">
              {e.line}:{e.col}
            </span>
          </button>
        </li>
      ))}
      {warnings.map((w, i) => (
        <li key={`w${i}`} className="flex items-start gap-2 px-3 py-1.5">
          <Badge tone="warning">Note</Badge>
          <span>{w}</span>
        </li>
      ))}
    </ul>
  );
}

export function HistoryPanel({
  path,
  content,
  disabled,
  onRevert,
}: {
  path: string;
  content: string;
  disabled: boolean;
  onRevert: (id: string) => void;
}) {
  const [versions, setVersions] = useState<VersionItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sel, setSel] = useState<{ id: string; content: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    api
      .versions(path)
      .then((r) => live && setVersions(r.versions))
      .catch((e) => {
        if (!live) return;
        setVersions([]);
        setError(e instanceof Error ? e.message : "Could not load history");
      });
    return () => {
      live = false;
    };
  }, [path]);

  const preview = async (id: string) => {
    if (sel?.id === id) return setSel(null);
    setBusy(id);
    try {
      const v = await api.version(path, id);
      setSel({ id, content: v.content });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not load that version");
    } finally {
      setBusy(null);
    }
  };

  if (versions === null) return <p className="p-3 text-sm text-muted">Loading history…</p>;
  return (
    <div>
      {error && <p role="alert" className="px-3 py-2 text-sm text-danger">{error}</p>}
      {versions.length === 0 && !error && <p className="p-3 text-sm text-muted">No backups yet. A backup is created before every save, delete and revert.</p>}
      <ul className="divide-y divide-border text-sm">
        {versions.map((v) => (
          <li key={v.id}>
            <div className="flex flex-wrap items-center gap-2 px-3 py-1.5">
              <span className="min-w-0 flex-1">
                <time dateTime={v.time}>{new Date(v.time).toLocaleString()}</time>
                <span className="ml-2 text-xs text-muted">
                  {v.bytes.toLocaleString()} B{v.userId ? ` · user ${v.userId.slice(0, 8)}` : ""} · {v.op}
                </span>
              </span>
              <Button size="sm" variant="secondary" loading={busy === v.id} onClick={() => void preview(v.id)} aria-pressed={sel?.id === v.id}>
                {sel?.id === v.id ? "Hide diff" : "Preview diff"}
              </Button>
              <Button size="sm" variant="danger" disabled={disabled} onClick={() => onRevert(v.id)}>
                Revert
              </Button>
            </div>
            {sel?.id === v.id && (
              <div className="border-t border-border">
                <p className="px-3 py-1 text-xs text-muted">Backup (old) vs your current editor (new)</p>
                <DiffView oldText={sel.content} newText={content} className="max-h-64" />
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
