"use client";

import { memo } from "react";
import { Button } from "@/components/ui";
import { friendlyName } from "@/components/blocks/simple-meta";
import { Ico } from "../icons";

/** Labelled move / duplicate / delete buttons for the selected section (text tooltips; delete shows an Undo toast). */
export const SectionBar = memo(function SectionBar({
  type,
  canUp,
  canDown,
  onUp,
  onDown,
  onDuplicate,
  onDelete,
}: {
  type: string;
  canUp: boolean;
  canDown: boolean;
  onUp: () => void;
  onDown: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  return (
    <div role="toolbar" aria-label="Selected section" className="flex flex-wrap items-center gap-1.5 border-b border-border bg-surface-muted/50 px-3 py-1.5">
      <span className="mr-2 text-sm font-medium text-text">{friendlyName(type)}</span>
      <Button size="sm" variant="secondary" disabled={!canUp} title="Move this section up" onClick={onUp}>
        <Ico name="up" className="h-4 w-4" />
        Move up
      </Button>
      <Button size="sm" variant="secondary" disabled={!canDown} title="Move this section down" onClick={onDown}>
        <Ico name="down" className="h-4 w-4" />
        Move down
      </Button>
      <Button size="sm" variant="secondary" title="Make a copy of this section" onClick={onDuplicate}>
        <Ico name="copy" className="h-4 w-4" />
        Duplicate
      </Button>
      <Button size="sm" variant="ghost" className="text-danger" title="Delete this section (you can undo)" onClick={onDelete}>
        <Ico name="trash" className="h-4 w-4" />
        Delete
      </Button>
    </div>
  );
});
