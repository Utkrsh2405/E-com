"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Block } from "@/components/blocks/registry";
import { discardDraft, publishPage, saveDraft, unpublishPage } from "@/lib/pages/actions";
import type { Toast } from "./Toasts";
import { blockAtPath, parseServerErrors } from "./validate";

export type ServerErrors = Map<string, { block: Block; messages: string[] }>;
type Busy = null | "save" | "publish" | "unpublish" | "discard";

const AUTOSAVE_MS = 30_000;

type Args = {
  id: string;
  blocks: Block[];
  push: (t: Omit<Toast, "id">, ms?: number) => number;
  select: (id: string | null, opts?: { scroll?: boolean; open?: boolean }) => void;
  initialPublished: boolean;
  initialDraft: boolean;
  initialBlocks: Block[];
};

/** Wraps the page server actions (signatures unchanged) with busy/dirty/autosave/error-mapping state. */
export function usePageActions({ id, blocks, push, select, initialPublished, initialDraft, initialBlocks }: Args) {
  const [published, setPublished] = useState(initialPublished);
  const [draftExists, setDraftExists] = useState(initialDraft);
  const [busy, setBusy] = useState<Busy>(null);
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [autosaveFailed, setAutosaveFailed] = useState(false);
  const [savedBlocks, setSavedBlocks] = useState<Block[]>(initialBlocks);
  const [serverErrors, setServerErrors] = useState<ServerErrors>(new Map());

  const blocksRef = useRef(blocks);
  const busyRef = useRef(false);
  const dirty = blocks !== savedBlocks;
  const dirtyRef = useRef(dirty);
  useEffect(() => {
    blocksRef.current = blocks;
    dirtyRef.current = dirty;
  });

  // Warn before leaving with unsaved changes.
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  const failWith = useCallback(
    (error: string, snapshot: Block[]) => {
      const byIndex = parseServerErrors(error);
      const next: ServerErrors = new Map();
      let first: string | null = null;
      for (const [path, messages] of byIndex) {
        const b = blockAtPath(snapshot, path);
        if (!b) continue;
        next.set(b.id, { block: b, messages });
        first ??= b.id;
      }
      setServerErrors(next);
      if (first) select(first, { scroll: true, open: true });
      push({ kind: "err", text: error }, 8000);
    },
    [push, select],
  );

  const run = useCallback(
    async (kind: Exclude<Busy, null>, fn: (snapshot: Block[]) => Promise<{ ok: boolean; error?: string }>, okText: string, after?: (snapshot: Block[]) => void, silent = false) => {
      if (busyRef.current) return;
      busyRef.current = true;
      const snapshot = blocksRef.current;
      if (!silent) setBusy(kind);
      try {
        const r = await fn(snapshot);
        if (r.ok) {
          setServerErrors(new Map());
          after?.(snapshot);
          if (!silent) push({ kind: "ok", text: okText });
        } else if (silent) setAutosaveFailed(true);
        else failWith(r.error ?? "Failed", snapshot);
      } catch {
        if (silent) setAutosaveFailed(true);
        else push({ kind: "err", text: "Request failed (are you signed in with pages:write?)" }, 8000);
      } finally {
        busyRef.current = false;
        if (!silent) setBusy(null);
      }
    },
    [push, failWith],
  );

  const markSaved = useCallback((snapshot: Block[]) => {
    setSavedBlocks(snapshot);
    setSavedAt(new Date());
    setAutosaveFailed(false);
  }, []);

  const save = useCallback(
    (silent: boolean) =>
      run(
        "save",
        (s) => saveDraft(id, s),
        "Draft saved",
        (s) => {
          markSaved(s);
          setDraftExists(true);
        },
        silent,
      ),
    [run, id, markSaved],
  );

  const publish = useCallback(
    () =>
      run(
        "publish",
        (s) => publishPage(id, s),
        "Published - live now",
        (s) => {
          markSaved(s);
          setDraftExists(false);
          setPublished(true);
        },
      ),
    [run, id, markSaved],
  );

  const unpublish = useCallback(() => run("unpublish", () => unpublishPage(id), "Unpublished", () => setPublished(false)), [run, id]);

  const discard = useCallback(() => {
    if (!window.confirm("Discard the saved draft? This reloads the published version.")) return;
    void run(
      "discard",
      () => discardDraft(id),
      "Draft discarded",
      () => {
        setSavedBlocks(blocksRef.current);
        window.location.reload();
      },
    );
  }, [run, id]);

  // Silent autosave every 30s while there are unsaved changes.
  useEffect(() => {
    const t = setInterval(() => {
      if (dirtyRef.current && !busyRef.current) void save(true);
    }, AUTOSAVE_MS);
    return () => clearInterval(t);
  }, [save]);

  return { published, draftExists, busy, savedAt, autosaveFailed, dirty, serverErrors, save, publish, unpublish, discard };
}
