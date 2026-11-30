import { CUSTOM_CODE_TYPE } from "@/components/blocks/custom-code-limits";
import { cloneWithNewIds, type Block } from "@/components/blocks/tree";
import { validateBlocks } from "@/lib/pages/schema";

const KEY = "pe.clipboard.v1";
const MARK = "custom-ecom-page-blocks";
export const MAX_CLIP_CHARS = 200_000;

export type Sanitized = { ok: true; blocks: Block[]; strippedCode: number } | { ok: false; error: string };

const strip = (list: Block[], out: { n: number }): Block[] =>
  list
    .filter((b) => {
      if (b.type === CUSTOM_CODE_TYPE) {
        out.n++;
        return false;
      }
      return true;
    })
    .map((b) => (b.children ? { ...b, children: strip(b.children, out) } : b));

/**
 * Turns UNTRUSTED block data (clipboard, localStorage) into safe blocks: strict server-grade validation, fresh ids
 * (no collisions), and Custom code removed when the user may not edit code.
 */
export function sanitizeBlocks(raw: unknown, canEditCode: boolean): Sanitized {
  const v = validateBlocks(raw);
  if (!v.ok) return { ok: false, error: v.error };
  if (!v.blocks.length) return { ok: false, error: "Nothing to paste" };
  let blocks = v.blocks.map(cloneWithNewIds);
  const removed = { n: 0 };
  if (!canEditCode) blocks = strip(blocks, removed);
  if (!blocks.length) return { ok: false, error: "Custom code needs the pages:code permission" };
  return { ok: true, blocks, strippedCode: removed.n };
}

export function serializeBlocks(blocks: Block[]): string {
  return JSON.stringify({ [MARK]: 1, blocks });
}

/** Parse clipboard text that we wrote ourselves. Returns null when the text is not our payload. */
export function parseClipboardText(text: string | null | undefined, canEditCode: boolean): Sanitized | null {
  if (!text || text.length > MAX_CLIP_CHARS || text[0] !== "{") return null;
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (!data || typeof data !== "object" || (data as Record<string, unknown>)[MARK] !== 1) return null;
  return sanitizeBlocks((data as Record<string, unknown>).blocks, canEditCode);
}

export function readLocalClipboard(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

/** Writes to the system clipboard when allowed AND to localStorage (works across pages and without permission). */
export async function writeClipboard(blocks: Block[]): Promise<boolean> {
  const text = serializeBlocks(blocks);
  if (text.length > MAX_CLIP_CHARS) return false;
  try {
    localStorage.setItem(KEY, text);
  } catch {
    /* private mode / quota: the system clipboard may still work */
  }
  try {
    await navigator.clipboard?.writeText(text);
  } catch {
    /* permission denied: localStorage copy is the fallback */
  }
  return true;
}
