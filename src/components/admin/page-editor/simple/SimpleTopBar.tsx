"use client";

import { memo, useMemo } from "react";
import Link from "next/link";
import { Badge, Button, cn } from "@/components/ui";
import type { Device } from "../Canvas";
import { Icon } from "../canvas/icons";
import { Ico } from "../icons";
import { PopMenu, type MenuGroup } from "./PopMenu";
import { pageStatus, saveText } from "./status";

type Props = {
  title: string;
  published: boolean;
  draftExists: boolean;
  dirty: boolean;
  busy: null | "save" | "publish" | "unpublish" | "discard";
  autosaveFailed: boolean;
  canUndo: boolean;
  canRedo: boolean;
  preview: boolean;
  device: Device;
  liveUrl: string;
  onDevice: (d: Device) => void;
  onColours: () => void;
  onStarter: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onHistory: () => void;
  onHelp: () => void;
  onSettings: () => void;
  onAdvanced: () => void;
  onPublish: () => void;
  onDiscard: () => void;
  onRestorePublished: () => void;
  onUnpublish: () => void;
  onTogglePreview: () => void;
};

const iconBtn =
  "inline-flex h-9 w-9 items-center justify-center rounded-lg text-text hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-35";

type MenuProps = Pick<Props, "published" | "draftExists" | "liveUrl" | "onColours" | "onStarter" | "onSettings" | "onHistory" | "onHelp" | "onAdvanced" | "onDiscard" | "onRestorePublished" | "onUnpublish">;

/** Everything that is not an everyday action lives in one grouped menu. Every capability stays reachable. */
export function buildMenuGroups(p: MenuProps): MenuGroup[] {
  const danger: MenuGroup["items"] = [];
  if (p.draftExists) danger.push({ label: "Discard changes", desc: "Throw away what you changed since the last publish.", icon: "trash", danger: true, onSelect: p.onDiscard });
  if (p.published) {
    danger.push({ label: "Restore last published version", desc: "Your current work stays in History.", icon: "undo", onSelect: p.onRestorePublished });
    danger.push({ label: "Take page offline", desc: "Visitors will no longer see this page.", icon: "eyeoff", danger: true, onSelect: p.onUnpublish });
  }
  const groups: MenuGroup[] = [
    {
      heading: "Design",
      items: [
        { label: "Colours & fonts", desc: "Change the look of your whole shop.", icon: "palette", onSelect: p.onColours },
        { label: "Start from a design", desc: "Begin with a ready-made page.", icon: "template", onSelect: p.onStarter },
      ],
    },
    {
      heading: "Page",
      items: [
        { label: "Page settings", desc: "Page name, address and search description.", icon: "settings", onSelect: p.onSettings },
        { label: "History", desc: "See and bring back earlier versions.", icon: "layers", onSelect: p.onHistory },
        ...(p.published ? [{ label: "View live page", desc: "Opens in a new tab.", icon: "eye", href: p.liveUrl }] : []),
      ],
    },
    {
      heading: "Help",
      items: [
        { label: "Help and tour", desc: "Quick tips and a short walkthrough.", icon: "faq", onSelect: p.onHelp },
        { label: "Switch to advanced editor", desc: "More controls for experienced users.", icon: "sliders", onSelect: p.onAdvanced },
      ],
    },
  ];
  if (danger.length) groups.push({ heading: "Careful", items: danger });
  return groups;
}

const DEVICES = [
  ["desktop", "Computer", "desktop"],
  ["mobile", "Phone", "phone"],
] as const;

/** Calm top bar: where you are, how it looks, undo/redo, Preview, and one Publish button. */
export const SimpleTopBar = memo(function SimpleTopBar(p: Props) {
  const working = p.busy !== null;
  const st = pageStatus(p.published, p.draftExists, p.dirty);
  const upToDate = p.published && !p.draftExists && !p.dirty;
  const { published, draftExists, liveUrl, onColours, onStarter, onSettings, onHistory, onHelp, onAdvanced, onDiscard, onRestorePublished, onUnpublish } = p;
  const groups = useMemo(
    () => buildMenuGroups({ published, draftExists, liveUrl, onColours, onStarter, onSettings, onHistory, onHelp, onAdvanced, onDiscard, onRestorePublished, onUnpublish }),
    [published, draftExists, liveUrl, onColours, onStarter, onSettings, onHistory, onHelp, onAdvanced, onDiscard, onRestorePublished, onUnpublish],
  );
  const saving = p.busy === "save";
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border bg-surface px-3 py-2 md:flex-nowrap">
      <div className="flex min-w-0 flex-1 items-center gap-2">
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
          <h1 className="truncate text-sm font-semibold leading-5 text-text">{p.title}</h1>
          <div className="flex items-center gap-1.5">
            <Badge tone={st.tone} className="hidden sm:inline-flex">
              {st.label}
            </Badge>
            <span data-tour="save" role="status" aria-live="polite" className={cn("inline-flex items-center gap-1 text-xs", p.autosaveFailed ? "text-danger" : "text-muted")}>
              {saving ? <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" aria-hidden="true" /> : !p.dirty && !p.autosaveFailed ? <Ico name="check" className="h-3 w-3 text-success" /> : null}
              {saveText(saving, p.autosaveFailed, p.dirty).replace("All changes saved", "Saved")}
            </span>
          </div>
        </div>
      </div>

      <div data-tour="device" role="group" aria-label="Preview size" className="order-last flex w-full justify-center md:order-none md:w-auto">
        <div className="flex rounded-lg bg-surface-muted p-0.5">
          {DEVICES.map(([d, label, icon]) => (
            <button
              key={d}
              type="button"
              aria-pressed={p.device === d}
              onClick={() => p.onDevice(d)}
              className={cn("inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-[13px] font-medium text-muted focus-visible:outline-2 focus-visible:outline-ring", p.device === d && "bg-surface text-text shadow-sm")}
            >
              <Ico name={icon} className="h-4 w-4" />
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-1 items-center justify-end gap-1.5">
        <div className="flex items-center" role="group" aria-label="Undo and redo">
          <button type="button" className={iconBtn} aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!p.canUndo} onClick={p.onUndo}>
            <Icon name="undo" className="h-[18px] w-[18px]" />
          </button>
          <button type="button" className={iconBtn} aria-label="Redo" title="Redo (Ctrl+Shift+Z)" disabled={!p.canRedo} onClick={p.onRedo}>
            <Icon name="redo" className="h-[18px] w-[18px]" />
          </button>
        </div>
        <Button variant="secondary" aria-pressed={p.preview} onClick={p.onTogglePreview} title="See your page without editing tools">
          <Ico name="eye" />
          <span className="hidden sm:inline">{p.preview ? "Back to editing" : "Preview"}</span>
        </Button>
        <span title={upToDate ? "Everything is published" : undefined}>
          <Button variant="primary" data-tour="publish" disabled={working || upToDate} loading={p.busy === "publish"} onClick={p.onPublish}>
            {upToDate && <Ico name="check" />}
            {upToDate ? "Published" : "Publish changes"}
          </Button>
        </span>
        <PopMenu
          label="More options"
          groups={groups}
          trigger={({ props }) => (
            <button type="button" data-tour="theme" title="More options" className={iconBtn} {...props}>
              <span aria-hidden="true" className="text-xl leading-none">
                ...
              </span>
            </button>
          )}
        />
      </div>
    </div>
  );
});
