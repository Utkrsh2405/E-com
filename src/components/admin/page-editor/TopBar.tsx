"use client";

import Link from "next/link";
import { Badge, Button, cn } from "@/components/ui";
import { ZOOM_MAX, ZOOM_MIN, type Device, type Zoom } from "./Canvas";
import { Icon } from "./canvas/icons";
import { Ico } from "./icons";

type Props = {
  title: string;
  published: boolean;
  draftExists: boolean;
  dirty: boolean;
  busy: null | "save" | "publish" | "unpublish" | "discard";
  savedAt: Date | null;
  autosaveFailed: boolean;
  canUndo: boolean;
  canRedo: boolean;
  preview: boolean;
  device: Device;
  onDevice: (d: Device) => void;
  zoom: Zoom;
  onZoom: (z: Zoom) => void;
  /** Which right-side panel is open (null = inspector). */
  panel: "settings" | "theme" | null;
  onPanel: (p: "settings" | "theme" | null) => void;
  onUndo: () => void;
  onRedo: () => void;
  onSave: () => void;
  onPublish: () => void;
  onUnpublish: () => void;
  onDiscard: () => void;
  onTogglePreview: () => void;
  /** Simple | Advanced switch (and other extras) rendered at the start of the right-hand group. */
  extras?: React.ReactNode;
};

const DEVICES: { id: Device; label: string; icon: string }[] = [
  { id: "desktop", label: "Desktop", icon: "desktop" },
  { id: "tablet", label: "Tablet (768px)", icon: "tablet" },
  { id: "mobile", label: "Mobile (375px)", icon: "phone" },
];

const hhmm = (d: Date) => d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });

export function TopBar(p: Props) {
  const working = p.busy !== null;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border bg-surface px-3 py-2">
      <Link
        href="/admin/pages"
        aria-label="Back to admin: exit the page editor"
        title="Exit to Pages"
        className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg px-2 text-sm font-medium text-muted hover:bg-surface-muted hover:text-text focus-visible:outline-2 focus-visible:outline-ring"
      >
        <Ico name="chevron" className="h-4 w-4 rotate-180" />
        <span className="hidden sm:inline">Exit</span>
      </Link>
      <div className="min-w-0">
        <h1 className="truncate text-base font-semibold text-text">{p.title}</h1>
        <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
          <Badge tone={p.published ? "success" : "neutral"}>{p.published ? "Published" : "Draft"}</Badge>
          {p.dirty ? <Badge tone="info">Unsaved changes</Badge> : p.draftExists ? <Badge tone="warning">Unpublished draft</Badge> : null}
          <span className="text-xs text-muted" aria-live="polite">
            {p.autosaveFailed ? "Autosave failed - fix errors and save manually" : p.savedAt ? `Saved ${hhmm(p.savedAt)}` : ""}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-0.5 md:ml-2" role="group" aria-label="History">
        <Tool label="Undo (Ctrl+Z)" icon="undo" disabled={!p.canUndo} onClick={p.onUndo} />
        <Tool label="Redo (Ctrl+Shift+Z)" icon="redo" disabled={!p.canRedo} onClick={p.onRedo} />
      </div>

      <div className="flex rounded-lg bg-surface-muted p-0.5" role="group" aria-label="Preview size" data-tour="device">
        {DEVICES.map((d) => (
          <button
            key={d.id}
            type="button"
            aria-pressed={p.device === d.id}
            aria-label={d.label}
            title={d.label}
            onClick={() => p.onDevice(d.id)}
            className={cn("inline-flex h-8 w-9 items-center justify-center rounded-md text-muted focus-visible:outline-2 focus-visible:outline-ring", p.device === d.id && "bg-surface text-text shadow-sm")}
          >
            <Ico name={d.icon} className="h-4 w-4" />
          </button>
        ))}
      </div>

      <div className="flex items-center gap-0.5" role="group" aria-label="Zoom">
        <Tool label="Zoom out" icon="minus" disabled={p.zoom !== "fit" && p.zoom <= ZOOM_MIN} onClick={() => p.onZoom(stepZoom(p.zoom, -1))} />
        <button
          type="button"
          onClick={() => p.onZoom(p.zoom === "fit" ? 100 : "fit")}
          title={p.zoom === "fit" ? "Fit to window (click for 100%)" : "Click to fit to window"}
          className="inline-flex h-9 min-w-[3.25rem] items-center justify-center rounded-lg px-1.5 text-xs font-medium text-text hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-ring"
        >
          {p.zoom === "fit" ? "Fit" : `${p.zoom}%`}
        </button>
        <Tool label="Zoom in" icon="plus" disabled={p.zoom !== "fit" && p.zoom >= ZOOM_MAX} onClick={() => p.onZoom(stepZoom(p.zoom, 1))} />
      </div>

      <div className="flex items-center gap-1" role="group" aria-label="Panels" data-tour="theme">
        <Button variant="ghost" size="sm" aria-pressed={p.panel === "settings"} onClick={() => p.onPanel(p.panel === "settings" ? null : "settings")}>
          <Icon name="settings" />
          Page settings
        </Button>
        <Button variant="ghost" size="sm" aria-pressed={p.panel === "theme"} onClick={() => p.onPanel(p.panel === "theme" ? null : "theme")}>
          <Icon name="palette" />
          Theme
        </Button>
      </div>

      <div className="ml-auto flex flex-wrap items-center gap-2">
        {p.extras}
        {p.draftExists && (
          <Button variant="ghost" size="sm" className="text-danger" disabled={working} loading={p.busy === "discard"} onClick={p.onDiscard}>
            Discard draft
          </Button>
        )}
        {p.published && (
          <Button variant="ghost" size="sm" disabled={working} loading={p.busy === "unpublish"} onClick={p.onUnpublish}>
            Unpublish
          </Button>
        )}
        <Button variant="secondary" aria-pressed={p.preview} onClick={p.onTogglePreview}>
          <Ico name="eye" />
          {p.preview ? "Back to editor" : "Preview"}
        </Button>
        <Button variant="secondary" disabled={working || !p.dirty} loading={p.busy === "save"} onClick={p.onSave} title="Ctrl+S" data-tour="save">
          Save draft
        </Button>
        <Button variant="primary" data-tour="publish" disabled={working} loading={p.busy === "publish"} onClick={p.onPublish}>
          Publish
        </Button>
      </div>
    </div>
  );
}

const ZOOM_STEPS = [50, 75, 100, 125, 150];
function stepZoom(z: Zoom, dir: -1 | 1): Zoom {
  const cur = z === "fit" ? 100 : z;
  const next = dir > 0 ? ZOOM_STEPS.find((x) => x > cur) : [...ZOOM_STEPS].reverse().find((x) => x < cur);
  return next ?? cur;
}

function Tool({ label, icon, onClick, disabled }: { label: string; icon: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-text hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-35"
    >
      <Icon name={icon} className="h-[18px] w-[18px]" />
    </button>
  );
}
