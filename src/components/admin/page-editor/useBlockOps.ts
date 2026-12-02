"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { describeBlock, newBlock } from "@/components/blocks/registry";
import { CUSTOM_CODE_TYPE, MAX_CUSTOM_CODE_BLOCKS } from "@/components/blocks/custom-code-limits";
import { cloneWithNewIds, duplicateBlock, findBlock, findLocation, flatten, isContainerType, removeBlock, type Block } from "@/components/blocks/tree";
import { parseClipboardText, readLocalClipboard, sanitizeBlocks, writeClipboard } from "./clipboard";
import { applyDrop, type DropItems, type DropSpot } from "./dnd/geometry";
import type { DragPayload } from "./dnd/store";
import { altFromFilename, precheckImage, uploadImage } from "./dnd/upload";
import { pushRecent, saveSection } from "./picker/saved";
import { notifySavedChanged } from "./picker/saved";
import type { Toast } from "./Toasts";
import type { Selection } from "./useSelection";
import { newId } from "./util";

export type Upload = { id: string; name: string; pct: number; error?: string };

type Args = {
  getTree: () => Block[];
  commit: (fn: (b: Block[]) => Block[], key?: string) => void;
  undo: () => void;
  sel: Selection;
  canEditCode: boolean;
  isLocked: (id: string) => boolean;
  push: (t: Omit<Toast, "id">, ms?: number) => number;
  announce: (msg: string) => void;
  /** Reveal a container in the layers tree / scroll the canvas to the block. */
  reveal: (ids: string[]) => void;
};

const codeCount = (tree: Block[]) => flatten(tree).filter((b) => b.type === CUSTOM_CODE_TYPE).length;

/** Every tree-level editor action (insert / move / duplicate / delete / clipboard / upload). All mutate through history. */
export function useBlockOps({ getTree, commit, undo, sel, canEditCode, isLocked, push, announce, reveal }: Args) {
  const [uploads, setUploads] = useState<Upload[]>([]);
  const argsRef = useRef({ canEditCode, isLocked, sel });
  useEffect(() => {
    argsRef.current = { canEditCode, isLocked, sel };
  });

  const fail = useCallback((text: string) => push({ kind: "err", text }, 5000), [push]);

  /** Commit a computed tree, select + reveal the affected blocks. */
  const land = useCallback(
    (tree: Block[], select: string[] | null, message?: string) => {
      commit(() => tree);
      if (select) {
        sel.set(select);
        reveal(select);
      }
      if (message) announce(message);
    },
    [commit, sel, reveal, announce],
  );

  /** First spot of the chain that accepts the items. */
  const tryChain = useCallback((spots: DropSpot[], items: DropItems) => {
    const tree = getTree();
    let last = "Cannot place the block here";
    for (const spot of spots) {
      const r = applyDrop(tree, spot, items);
      if (r.ok) return { ok: true as const, res: r, spot };
      last = r.error;
    }
    return { ok: false as const, error: last };
  }, [getTree]);

  /** Where "add" lands by default: inside the selected container, else after the selection, else at the end. */
  const defaultSpots = useCallback((): DropSpot[] => {
    const tree = getTree();
    const p = argsRef.current.sel.primary;
    const out: DropSpot[] = [];
    const b = p ? findBlock(tree, p) : null;
    const loc = p ? findLocation(tree, p) : null;
    if (b && loc) {
      if (isContainerType(b.type)) out.push({ parentId: b.id, index: b.children?.length ?? 0 });
      out.push({ parentId: loc.parentId, index: loc.index + 1 });
    }
    out.push({ parentId: null, index: tree.length });
    return out;
  }, [getTree]);

  const insertBlocks = useCallback(
    (blocks: Block[], spot?: DropSpot, label = "block"): boolean => {
      const spots = spot ? [spot, { parentId: null, index: getTree().length }] : defaultSpots();
      const r = tryChain(spots, { kind: "insert", blocks });
      if (!r.ok) {
        fail(r.error);
        return false;
      }
      if (!argsRef.current.canEditCode && codeCount(r.res.tree) > codeCount(getTree())) {
        fail("Custom code needs the pages:code permission");
        return false;
      }
      if (codeCount(r.res.tree) > MAX_CUSTOM_CODE_BLOCKS) {
        fail(`At most ${MAX_CUSTOM_CODE_BLOCKS} Custom code blocks per page`);
        return false;
      }
      land(r.res.tree, r.res.ids.slice(0, 1), `Added ${label}`);
      return true;
    },
    [defaultSpots, tryChain, fail, land, getTree],
  );

  const addType = useCallback(
    (type: string, spot?: DropSpot) => {
      if (type === CUSTOM_CODE_TYPE && !argsRef.current.canEditCode) return fail("Requires the pages:code permission");
      const nb = newBlock(type);
      if (!nb) return;
      pushRecent(type);
      insertBlocks([nb], spot, describeBlock(nb));
    },
    [insertBlocks, fail],
  );

  const insertTemplate = useCallback(
    (blocks: Block[], name: string, spot?: DropSpot): boolean => {
      const s = sanitizeBlocks(blocks, argsRef.current.canEditCode);
      if (!s.ok) {
        fail(s.error);
        return false;
      }
      if (s.strippedCode) push({ kind: "info", text: "Custom code was left out (needs the pages:code permission)" });
      return insertBlocks(s.blocks, spot, name);
    },
    [insertBlocks, fail, push],
  );

  const moveTo = useCallback(
    (ids: string[], spot: DropSpot) => {
      const tree = getTree();
      const lockedHit = ids.find((i) => argsRef.current.isLocked(i));
      if (lockedHit) return fail("Locked blocks cannot be moved");
      const r = applyDrop(tree, spot, { kind: "move", ids });
      if (!r.ok) return fail(r.error);
      if (r.tree === tree) return;
      land(r.tree, r.ids, `Moved ${r.ids.length > 1 ? `${r.ids.length} blocks` : describeBlock(findBlock(tree, r.ids[0])!)}`);
    },
    [getTree, fail, land],
  );

  /** Alt+Up / Alt+Down: step through the siblings, leaving the container at its first/last slot. */
  const moveBy = useCallback(
    (delta: -1 | 1) => {
      const ids = argsRef.current.sel.ids;
      if (!ids.length) return;
      let tree = getTree();
      const ordered = [...ids].sort((a, b) => {
        const la = findLocation(tree, a);
        const lb = findLocation(tree, b);
        return delta < 0 ? (la?.index ?? 0) - (lb?.index ?? 0) : (lb?.index ?? 0) - (la?.index ?? 0);
      });
      let moved = 0;
      let last = "";
      for (const id of ordered) {
        const loc = findLocation(tree, id);
        if (!loc || argsRef.current.isLocked(id)) continue;
        const siblings = loc.parentId ? (findBlock(tree, loc.parentId)?.children ?? []) : tree;
        let spot: DropSpot | null = null;
        const target = siblings[loc.index + delta];
        if (target) spot = { parentId: loc.parentId, index: delta < 0 ? loc.index - 1 : loc.index + 2 };
        else if (loc.parentId) {
          const pl = findLocation(tree, loc.parentId);
          if (pl) spot = { parentId: pl.parentId, index: delta < 0 ? pl.index : pl.index + 1 };
        }
        if (!spot) continue;
        const r = applyDrop(tree, spot, { kind: "move", ids: [id] });
        if (!r.ok) continue;
        tree = r.tree;
        moved++;
        last = id;
      }
      if (!moved) return announce(delta < 0 ? "Already first" : "Already last");
      commit(() => tree);
      reveal(ids);
      const loc = findLocation(tree, last);
      announce(`Moved ${delta < 0 ? "up" : "down"}${loc ? `, position ${loc.index + 1}` : ""}`);
    },
    [getTree, commit, reveal, announce],
  );

  const outdent = useCallback(() => {
    const id = argsRef.current.sel.primary;
    const tree = getTree();
    const loc = id ? findLocation(tree, id) : null;
    if (!id || !loc) return;
    if (!loc.parentId) return announce("Already at the top level");
    const pl = findLocation(tree, loc.parentId);
    if (!pl) return;
    moveTo([id], { parentId: pl.parentId, index: pl.index + 1 });
    announce("Moved out of the container");
  }, [getTree, moveTo, announce]);

  const indent = useCallback(() => {
    const id = argsRef.current.sel.primary;
    const tree = getTree();
    const loc = id ? findLocation(tree, id) : null;
    if (!id || !loc) return;
    const siblings = loc.parentId ? (findBlock(tree, loc.parentId)?.children ?? []) : tree;
    const prev = siblings[loc.index - 1];
    if (!prev || !isContainerType(prev.type)) return announce("Nothing above to move into: the previous block is not a section");
    moveTo([id], { parentId: prev.id, index: prev.children?.length ?? 0 });
    announce("Moved into the section above");
  }, [getTree, moveTo, announce]);

  const duplicate = useCallback(
    (idsIn?: string[]) => {
      const ids = idsIn ?? argsRef.current.sel.ids;
      let tree = getTree();
      const created: string[] = [];
      for (const id of ids) {
        const src = findBlock(tree, id);
        if (!src) continue;
        if (!argsRef.current.canEditCode && flatten([src]).some((b) => b.type === CUSTOM_CODE_TYPE)) return fail("Cannot duplicate: requires the pages:code permission");
        const r = duplicateBlock(tree, id);
        if (!r.ok) return fail(r.error);
        tree = r.tree;
        if (r.newId) created.push(r.newId);
      }
      if (!created.length) return;
      if (codeCount(tree) > MAX_CUSTOM_CODE_BLOCKS) return fail(`At most ${MAX_CUSTOM_CODE_BLOCKS} Custom code blocks per page`);
      land(tree, created, created.length > 1 ? `Duplicated ${created.length} blocks` : "Duplicated block");
    },
    [getTree, fail, land],
  );

  const remove = useCallback(
    (idsIn?: string[], silent = false) => {
      const ids = idsIn ?? argsRef.current.sel.ids;
      const before = getTree();
      const doomed = ids.filter((i) => findBlock(before, i));
      if (!doomed.length) return;
      if (doomed.some((i) => argsRef.current.isLocked(i))) return fail("Locked blocks cannot be deleted");
      let after = before;
      for (const id of doomed) after = removeBlock(after, id);
      // Next selection: following sibling, else previous sibling, else the parent.
      const loc = findLocation(before, doomed[0]);
      let next: string | null = null;
      if (loc) {
        const siblings = loc.parentId ? (findBlock(before, loc.parentId)?.children ?? []) : before;
        next = siblings.slice(loc.index + 1).find((b) => !doomed.includes(b.id))?.id ?? siblings.slice(0, loc.index).reverse().find((b) => !doomed.includes(b.id))?.id ?? loc.parentId;
      }
      const removed = doomed.map((i) => findBlock(before, i)!).filter(Boolean);
      commit(() => after);
      sel.set(next ? [next] : []);
      announce(`Deleted ${doomed.length > 1 ? `${doomed.length} blocks` : describeBlock(removed[0])}`);
      if (silent) return;
      push(
        {
          kind: "info",
          text: doomed.length > 1 ? `Deleted ${doomed.length} blocks` : `Deleted "${describeBlock(removed[0])}"`,
          action: {
            label: "Undo",
            run: () => {
              if (getTree() === after) {
                undo();
                sel.set(doomed);
              } else {
                const back = sanitizeBlocks(removed, true);
                if (back.ok) insertBlocks(back.blocks);
              }
            },
          },
        },
        6000,
      );
    },
    [getTree, commit, sel, announce, push, fail, undo, insertBlocks],
  );

  const copy = useCallback(
    async (idsIn?: string[]) => {
      const ids = idsIn ?? argsRef.current.sel.ids;
      const tree = getTree();
      const blocks = ids.map((i) => findBlock(tree, i)).filter((b): b is Block => !!b);
      if (!blocks.length) return;
      const ok = await writeClipboard(blocks);
      if (ok) push({ kind: "ok", text: blocks.length > 1 ? `Copied ${blocks.length} blocks` : "Block copied" }, 2000);
      else fail("Too large to copy");
      return ok;
    },
    [getTree, push, fail],
  );

  const cut = useCallback(async () => {
    const ids = argsRef.current.sel.ids;
    if (ids.some((i) => argsRef.current.isLocked(i))) return fail("Locked blocks cannot be cut");
    if (await copy(ids)) remove(ids, true);
  }, [copy, remove, fail]);

  /** Paste from the paste event text (when it is our payload) or the localStorage fallback. Returns true when handled. */
  const paste = useCallback(
    (text: string | null): boolean => {
      const parsed = parseClipboardText(text, argsRef.current.canEditCode) ?? parseClipboardText(readLocalClipboard(), argsRef.current.canEditCode);
      if (!parsed) {
        push({ kind: "info", text: "Nothing to paste. Copy a block first." }, 3000);
        return false;
      }
      if (!parsed.ok) {
        fail(`Cannot paste: ${parsed.error}`);
        return true;
      }
      if (parsed.strippedCode) push({ kind: "info", text: "Custom code was left out (needs the pages:code permission)" });
      insertBlocks(parsed.blocks, undefined, parsed.blocks.length > 1 ? `${parsed.blocks.length} pasted blocks` : "pasted block");
      return true;
    },
    [insertBlocks, push, fail],
  );

  const selectParent = useCallback(() => {
    const p = argsRef.current.sel.primary;
    if (!p) return;
    const loc = findLocation(getTree(), p);
    if (loc?.parentId) {
      sel.select(loc.parentId);
      announce("Selected parent");
    } else sel.select(null);
  }, [getTree, sel, announce]);

  const saveAsTemplate = useCallback(
    (id: string) => {
      const b = findBlock(getTree(), id);
      if (!b) return;
      const name = window.prompt("Name for this saved section", describeBlock(b));
      if (name === null) return;
      const r = saveSection(name, [b]);
      if (r.ok) {
        notifySavedChanged();
        push({ kind: "ok", text: "Saved. Find it under Add > Saved." }, 3500);
      } else fail(r.error);
    },
    [getTree, push, fail],
  );

  /* ---------- desktop files -> Image blocks ---------- */

  const uploadFiles = useCallback(
    async (files: File[], spot: DropSpot) => {
      const images = files.filter((f) => f.type.startsWith("image/")).slice(0, 10);
      if (!images.length) return fail("Drop image files (JPG, PNG, WebP, AVIF, GIF)");
      let idx = spot.index;
      let parent = spot.parentId;
      for (const file of images) {
        const err = precheckImage(file);
        if (err) {
          fail(err);
          continue;
        }
        const uid = newId("u");
        setUploads((u) => [...u, { id: uid, name: file.name, pct: 0 }]);
        const r = await uploadImage(file, (pct) => setUploads((u) => u.map((x) => (x.id === uid ? { ...x, pct } : x))));
        if (!r.ok) {
          setUploads((u) => u.map((x) => (x.id === uid ? { ...x, error: r.error } : x)));
          setTimeout(() => setUploads((u) => u.filter((x) => x.id !== uid)), 6000);
          continue;
        }
        setUploads((u) => u.filter((x) => x.id !== uid));
        const nb = newBlock("Image");
        if (!nb) continue;
        nb.props = { ...nb.props, image: { url: r.url, alt: altFromFilename(file.name) } };
        const tree = getTree();
        if (parent && !findBlock(tree, parent)) {
          parent = null;
          idx = tree.length;
        }
        let res = applyDrop(tree, { parentId: parent, index: idx }, { kind: "insert", blocks: [nb] });
        if (!res.ok) res = applyDrop(tree, { parentId: null, index: tree.length }, { kind: "insert", blocks: [nb] });
        if (!res.ok) {
          fail(res.error);
          continue;
        }
        land(res.tree, [nb.id], "Added image");
        idx++;
      }
    },
    [getTree, fail, land],
  );

  /** One entry point for every drop target (canvas, layers). */
  const drop = useCallback(
    (payload: DragPayload, spot: DropSpot, files?: File[]) => {
      if (payload.kind === "new") addType(payload.type, spot);
      else if (payload.kind === "template") insertTemplate(payload.blocks.map(cloneWithNewIds), payload.name, spot);
      else if (payload.kind === "move") moveTo(payload.ids, spot);
      else if (files?.length) void uploadFiles(files, spot);
    },
    [addType, insertTemplate, moveTo, uploadFiles],
  );

  /** Dry-run used for live drop indicators: null when allowed, otherwise the reason. */
  const dropError = useCallback(
    (payload: DragPayload, spot: DropSpot): string | null => {
      const tree = getTree();
      let items: DropItems;
      if (payload.kind === "move") {
        if (payload.ids.some((i) => argsRef.current.isLocked(i))) return "Locked blocks cannot be moved";
        items = { kind: "move", ids: payload.ids };
      } else if (payload.kind === "new") {
        if (payload.type === CUSTOM_CODE_TYPE && !argsRef.current.canEditCode) return "Requires the pages:code permission";
        const nb = newBlock(payload.type);
        if (!nb) return "Unknown block";
        items = { kind: "insert", blocks: [nb] };
      } else if (payload.kind === "template") items = { kind: "insert", blocks: payload.blocks.map(cloneWithNewIds) };
      else {
        const nb = newBlock("Image");
        if (!nb) return "Unavailable";
        items = { kind: "insert", blocks: [nb] };
      }
      const r = applyDrop(tree, spot, items);
      return r.ok ? null : r.error;
    },
    [getTree],
  );

  const dismissUpload = useCallback((id: string) => setUploads((u) => u.filter((x) => x.id !== id)), []);

  return useMemo(
    () => ({ addType, insertBlocks, insertTemplate, moveTo, moveBy, outdent, indent, duplicate, remove, copy, cut, paste, selectParent, saveAsTemplate, drop, dropError, uploads, dismissUpload }),
    [addType, insertBlocks, insertTemplate, moveTo, moveBy, outdent, indent, duplicate, remove, copy, cut, paste, selectParent, saveAsTemplate, drop, dropError, uploads, dismissUpload],
  );
}

export type BlockOps = ReturnType<typeof useBlockOps>;
