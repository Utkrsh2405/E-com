"use client";

import type { Upload } from "../useBlockOps";

/** Progress of images dropped from the desktop (uploads run through POST /api/media). */
export function UploadTray({ uploads, onDismiss }: { uploads: Upload[]; onDismiss: (id: string) => void }) {
  if (!uploads.length) return null;
  return (
    <div className="pointer-events-none absolute bottom-3 left-3 z-20 flex w-64 flex-col gap-2" role="status" aria-live="polite">
      {uploads.map((u) => (
        <div key={u.id} className="pointer-events-auto rounded-lg border border-border bg-surface p-2.5 text-xs shadow-lg">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate font-medium text-text">{u.name}</span>
            {u.error ? (
              <button type="button" onClick={() => onDismiss(u.id)} className="text-muted hover:text-text" aria-label="Dismiss">
                Dismiss
              </button>
            ) : (
              <span className="tabular-nums text-muted">{u.pct}%</span>
            )}
          </div>
          {u.error ? (
            <p className="mt-1 text-danger">{u.error}</p>
          ) : (
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-muted" role="progressbar" aria-valuenow={u.pct} aria-valuemin={0} aria-valuemax={100} aria-label={`Uploading ${u.name}`}>
              <div className="h-full bg-accent transition-[width]" style={{ width: `${u.pct}%` }} />
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
