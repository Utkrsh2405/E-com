import { useCallback, useEffect, useState } from "react";
import { sanitizeBlocks } from "../clipboard";
import type { Block } from "@/components/blocks/tree";
import { newId } from "../util";

const KEY = "pe.saved-sections.v1";
const RECENT_KEY = "pe.recent-blocks.v1";
export const MAX_SAVED = 30;
const MAX_ITEM_CHARS = 100_000;

export type SavedSection = { id: string; name: string; blocks: Block[] };

function readRaw(): unknown[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

/** Saved sections are re-validated on every load: localStorage is never trusted. */
export function loadSaved(canEditCode: boolean): SavedSection[] {
  const out: SavedSection[] = [];
  for (const r of readRaw().slice(0, MAX_SAVED)) {
    if (!r || typeof r !== "object") continue;
    const { id, name, blocks } = r as Record<string, unknown>;
    if (typeof id !== "string" || typeof name !== "string") continue;
    const s = sanitizeBlocks(blocks, canEditCode);
    if (s.ok) out.push({ id: id.slice(0, 40), name: name.slice(0, 60), blocks: s.blocks });
  }
  return out;
}

function persist(list: SavedSection[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

export function saveSection(name: string, blocks: Block[]): { ok: true } | { ok: false; error: string } {
  const list = readRaw() as SavedSection[];
  if (list.length >= MAX_SAVED) return { ok: false, error: `At most ${MAX_SAVED} saved sections` };
  const entry = { id: newId("s"), name: name.trim().slice(0, 60) || "Saved section", blocks };
  if (JSON.stringify(entry).length > MAX_ITEM_CHARS) return { ok: false, error: "This section is too large to save" };
  return persist([entry, ...list]) ? { ok: true } : { ok: false, error: "Browser storage is unavailable" };
}

export function deleteSaved(id: string) {
  persist((readRaw() as SavedSection[]).filter((s) => s?.id !== id));
}

/** Reactive list; `refresh()` re-reads storage (also listens to the `storage` event for other tabs). */
export function useSavedSections(canEditCode: boolean) {
  const [list, setList] = useState<SavedSection[]>(() => loadSaved(canEditCode));
  const refresh = useCallback(() => setList(loadSaved(canEditCode)), [canEditCode]);
  useEffect(() => {
    const h = (e: StorageEvent) => e.key === KEY && refresh();
    window.addEventListener("storage", h);
    window.addEventListener("pe-saved-changed", refresh);
    return () => {
      window.removeEventListener("storage", h);
      window.removeEventListener("pe-saved-changed", refresh);
    };
  }, [refresh]);
  return { list, refresh };
}

export const notifySavedChanged = () => window.dispatchEvent(new Event("pe-saved-changed"));

/** Recently added block types (most recent first, max 6). */
export function loadRecent(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, 6) : [];
  } catch {
    return [];
  }
}
export function pushRecent(type: string) {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify([type, ...loadRecent().filter((t) => t !== type)].slice(0, 6)));
  } catch {
    /* ignore */
  }
}
