import { createHash } from "node:crypto";

/** Server-side helpers for the "CustomCode" block permission gate (pure: no DB, no session). */

import { CUSTOM_CODE_TYPE } from "@/components/blocks/custom-code-limits";

export { CODE_PERMISSION, CUSTOM_CODE_TYPE, MAX_CUSTOM_CODE_BLOCKS } from "@/components/blocks/custom-code-limits";

type BlockLike = { id: string; type: string; props: Record<string, unknown>; children?: readonly BlockLike[] };

/** Depth-first list of every block in a (possibly nested) tree. */
export function flattenBlocks<T extends { children?: readonly T[] }>(tree: readonly T[]): T[] {
  const out: T[] = [];
  const walk = (list: readonly T[]) => {
    for (const b of list) {
      out.push(b);
      if (b.children?.length) walk(b.children);
    }
  };
  walk(tree);
  return out;
}

/** CustomCode blocks anywhere in the tree. */
export const customCodeBlocks = <T extends { type: string; children?: readonly T[] }>(tree: readonly T[]): T[] => flattenBlocks(tree).filter(isCustomCode);

export const isCustomCode = (b: { type: string }) => b.type === CUSTOM_CODE_TYPE;

const str = (v: unknown) => (typeof v === "string" ? v : "");

/** The three code strings of a block (anything non-string counts as empty). */
export function codeOf(block: Pick<BlockLike, "props">): { html: string; css: string; js: string } {
  const p = block.props ?? {};
  return { html: str(p.html), css: str(p.css), js: str(p.js) };
}

const sameCode = (a: BlockLike, b: BlockLike) => {
  const x = codeOf(a);
  const y = codeOf(b);
  return x.html === y.html && x.css === y.css && x.js === y.js;
};


/**
 * CustomCode blocks in `newBlocks` that are new (no stored block with that id) or whose html/css/js differ from
 * every stored block with that id. Both lists are walked as full trees (containers included). `oldBlocks` should be the concatenation of the page's live AND draft blocks:
 * code that already exists in either is not "changed" when re-saved. Reordering, restyling, hiding, relabelling
 * and deleting never count.
 */
export function diffCustomCode(oldBlocks: readonly BlockLike[], newBlocks: readonly BlockLike[]): { changedIds: string[] } {
  const stored = new Map<string, BlockLike[]>();
  for (const b of flattenBlocks(oldBlocks)) {
    if (!isCustomCode(b)) continue;
    const list = stored.get(b.id);
    if (list) list.push(b);
    else stored.set(b.id, [b]);
  }
  const changedIds: string[] = [];
  for (const b of flattenBlocks(newBlocks)) {
    if (!isCustomCode(b)) continue;
    const prev = stored.get(b.id);
    if (!prev || !prev.some((o) => sameCode(o, b))) changedIds.push(b.id);
  }
  return { changedIds };
}

/** sha256 (hex) of a block's html/css/js; for audit metadata, so the code itself is never logged. */
export function codeDigest(block: Pick<BlockLike, "props">): string {
  const { html, css, js } = codeOf(block);
  return createHash("sha256").update(`${html}\u0000${css}\u0000${js}`).digest("hex");
}
