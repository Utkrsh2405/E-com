"use client";

import { memo, useMemo } from "react";
import { describeBlock } from "@/components/blocks/registry";
import { findBlock, findLocation, type Block } from "@/components/blocks/tree";
import { cn } from "@/components/ui";
import { Ico } from "../icons";

/** Ancestor chain of a block (outermost first), ending with the block itself. */
export function pathTo(tree: readonly Block[], id: string): Block[] {
  const chain: Block[] = [];
  let cur: string | null = id;
  for (let guard = 0; cur && guard < 8; guard++) {
    const b = findBlock(tree, cur);
    if (!b) break;
    chain.unshift(b);
    cur = findLocation(tree, cur)?.parentId ?? null;
  }
  return chain;
}

/** "Page > Section > Block" trail for the selected block; each crumb selects that ancestor. */
export const Breadcrumbs = memo(function Breadcrumbs({ tree, selectedId, onSelect }: { tree: Block[]; selectedId: string | null; onSelect: (id: string | null) => void }) {
  const chain = useMemo(() => (selectedId ? pathTo(tree, selectedId) : []), [tree, selectedId]);
  return (
    <nav aria-label="Selection breadcrumbs" className="flex min-h-9 items-center gap-1 overflow-x-auto border-b border-border bg-surface px-3 py-1 text-xs">
      <button type="button" onClick={() => onSelect(null)} className={cn("rounded px-1.5 py-1 hover:bg-surface-muted", chain.length ? "text-muted" : "font-semibold text-text")}>
        Page
      </button>
      {chain.map((b, i) => {
        const last = i === chain.length - 1;
        return (
          <span key={b.id} className="flex items-center gap-1">
            <Ico name="chevron" className="h-3 w-3 shrink-0 text-muted" />
            <button
              type="button"
              aria-current={last ? "true" : undefined}
              onClick={() => onSelect(b.id)}
              className={cn("max-w-[12rem] truncate rounded px-1.5 py-1 hover:bg-surface-muted", last ? "font-semibold text-text" : "text-muted")}
            >
              {describeBlock(b)}
            </button>
          </span>
        );
      })}
    </nav>
  );
});
