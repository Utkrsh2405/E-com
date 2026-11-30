"use client";

import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button, Field, Input, Select } from "@/components/ui";
import { EDITABLE_EXTENSIONS } from "@/lib/file-editor/constants";
import { DiffView, useDiff, DiffStats } from "./DiffView";

/** Native <dialog> modal: focus trap, Escape and inert background come from the browser. */
export function Modal({
  title,
  onClose,
  children,
  footer,
  wide,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    const prev = document.activeElement as HTMLElement | null;
    if (!d.open) d.showModal();
    return () => {
      if (d.open) d.close();
      prev?.focus?.();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      className={`m-auto w-[calc(100vw-2rem)] rounded-xl border border-border bg-surface p-0 text-text shadow-2xl backdrop:bg-black/50 ${wide ? "max-w-3xl" : "max-w-md"}`}
    >
      <div className="flex max-h-[85dvh] flex-col">
        <h2 id={titleId} className="border-b border-border px-5 py-3 text-base font-semibold">
          {title}
        </h2>
        <div className="min-h-0 flex-1 overflow-auto px-5 py-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-border px-5 py-3">{footer}</div>}
      </div>
    </dialog>
  );
}

export function ConfirmDialog({
  title,
  children,
  confirmLabel,
  danger,
  busy,
  onConfirm,
  onClose,
}: {
  title: string;
  children: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} autoFocus>
            Cancel
          </Button>
          <Button variant={danger ? "danger" : "primary"} loading={busy} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="text-sm">{children}</div>
    </Modal>
  );
}

export function GoToLineDialog({ max, onGo, onClose }: { max: number; onGo: (line: number) => void; onClose: () => void }) {
  const [v, setV] = useState("");
  const n = Number(v);
  const valid = Number.isInteger(n) && n >= 1 && n <= max;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (valid) onGo(n);
  };
  return (
    <Modal title="Go to line" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <Field label={`Line number (1 - ${max})`} htmlFor="fe-goto">
          <Input id="fe-goto" inputMode="numeric" autoFocus value={v} onChange={(e) => setV(e.target.value.replace(/\D/g, ""))} />
        </Field>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={!valid}>
            Go
          </Button>
        </div>
      </form>
    </Modal>
  );
}

const STARTERS: Record<string, (name: string) => string> = {
  tsx: (n) => `export default function ${n.replace(/[^A-Za-z0-9]/g, "") || "Component"}() {\n  return <div></div>;\n}\n`,
  css: () => "/* Theme styles */\n",
  json: () => "{}\n",
  md: (n) => `# ${n}\n`,
};

export function NewFileDialog({
  folders,
  initialFolder,
  busy,
  error,
  onCreate,
  onClose,
}: {
  folders: string[];
  initialFolder: string;
  busy: boolean;
  error: string | null;
  onCreate: (path: string, content: string) => void;
  onClose: () => void;
}) {
  const [folder, setFolder] = useState(folders.includes(initialFolder) ? initialFolder : (folders[0] ?? ""));
  const [name, setName] = useState("");
  const [local, setLocal] = useState<string | null>(null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const n = name.trim();
    const ext = n.includes(".") ? n.slice(n.lastIndexOf(".")).toLowerCase() : "";
    if (!n) return setLocal("Enter a file name.");
    if (/[\\:*?"<>|%]/.test(n) || n.startsWith("/") || n.split("/").some((s) => s === ".." || s === "." || s === "")) {
      return setLocal("File name contains characters that are not allowed.");
    }
    if (!(EDITABLE_EXTENSIONS as readonly string[]).includes(ext)) return setLocal(`Extension must be one of: ${EDITABLE_EXTENSIONS.join(" ")}`);
    setLocal(null);
    const base = n.slice(n.lastIndexOf("/") + 1);
    const stem = base.slice(0, base.lastIndexOf("."));
    onCreate(`${folder}/${n}`, STARTERS[ext.slice(1)]?.(stem) ?? "");
  };

  return (
    <Modal title="New file" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Folder" htmlFor="fe-new-folder" hint="Only allowed folders are listed.">
          <Select id="fe-new-folder" value={folder} onChange={(e) => setFolder(e.target.value)}>
            {folders.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="File name" htmlFor="fe-new-name" error={local ?? error ?? undefined} hint={`e.g. Banner.tsx. Allowed: ${EDITABLE_EXTENSIONS.join(" ")}`}>
          <Input id="fe-new-name" autoFocus value={name} onChange={(e) => setName(e.target.value)} aria-invalid={!!(local ?? error)} />
        </Field>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={busy} disabled={!folder}>
            Create file
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export function ConflictDialog({
  mine,
  disk,
  busy,
  onReload,
  onOverwrite,
  onClose,
}: {
  mine: string;
  disk: string | null;
  busy: boolean;
  onReload: () => void;
  onOverwrite: () => void;
  onClose: () => void;
}) {
  const { stats } = useDiff(disk ?? "", mine);
  return (
    <Modal
      title="File changed on disk"
      wide
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="secondary" onClick={onReload} disabled={busy || disk === null}>
            Reload from disk (discard my edits)
          </Button>
          <Button variant="danger" onClick={onOverwrite} loading={busy} disabled={disk === null}>
            Overwrite disk with my version
          </Button>
        </>
      }
    >
      <p className="mb-3 text-sm">
        This file was modified after you opened it (another tab, a teammate or a tool). Review the differences. Overwriting backs up the on-disk version first.
      </p>
      {disk === null ? (
        <p className="text-sm text-muted">Loading the current version…</p>
      ) : (
        <>
          <p className="mb-1 text-xs text-muted">
            On disk (old) vs your edits (new) <DiffStats {...stats} />
          </p>
          <DiffView oldText={disk} newText={mine} className="max-h-[45dvh] rounded-lg border border-border" />
        </>
      )}
    </Modal>
  );
}
