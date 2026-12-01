"use client";

import { useId, useState } from "react";
import type { Block } from "@/components/blocks/registry";
import { ANCHOR_RE } from "@/components/blocks/shared";
import { Button, Input, Switch } from "@/components/ui";
import { FieldShell } from "../fields/FieldShell";
import { isObj, type Obj } from "../util";
import { responsiveOf, withResponsive } from "./style-model";

/** In-memory style clipboard shared by all inspector instances (not persisted). */
let styleClipboard: Obj | null = null;

export function AdvancedTab({
  block,
  onStyle,
  onProp,
}: {
  block: Block;
  onStyle: (name: string, value: unknown) => void;
  onProp: (name: string, value: unknown) => void;
}) {
  const id = useId();
  const [, bump] = useState(0);
  const style: Obj = isObj(block.props.style) ? block.props.style : {};
  const anchor = typeof style.anchorId === "string" ? style.anchorId : "";
  const err = anchor && !ANCHOR_RE.test(anchor) ? "Start with a letter; letters, numbers, - and _ only (max 64)." : null;
  const tabletHidden = responsiveOf(style, "tablet").hide === true;
  const hasStyle = Object.keys(style).length > 0;
  return (
    <div className="space-y-4">
      <FieldShell id={id} label="Anchor id" help="For in-page links, e.g. #faq. Letters, numbers, - and _ only." error={err}>
        <Input id={id} value={anchor} maxLength={64} placeholder="e.g. faq" aria-invalid={err ? true : undefined} onChange={(e) => onStyle("anchorId", e.target.value === "" ? undefined : e.target.value)} />
      </FieldShell>

      <fieldset className="space-y-2 border-0 p-0">
        <legend className="p-0 text-[13px] font-medium text-text">Visibility</legend>
        <Switch checked={style.hideOnDesktop === true} onChange={(e) => onStyle("hideOnDesktop", e.target.checked ? true : undefined)} label="Hide on desktop" />
        <Switch checked={tabletHidden} onChange={(e) => onStyle("responsive", withResponsive(style, "tablet", "hide", e.target.checked ? true : undefined))} label="Hide on tablet" />
        <Switch checked={style.hideOnMobile === true} onChange={(e) => onStyle("hideOnMobile", e.target.checked ? true : undefined)} label="Hide on mobile" />
        <p className="text-xs text-muted">Hidden blocks stay in the editor but are not shown to visitors on those screen sizes.</p>
      </fieldset>

      <fieldset className="space-y-2 border-0 p-0">
        <legend className="p-0 text-[13px] font-medium text-text">Styles</legend>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="secondary"
            disabled={!hasStyle}
            onClick={() => {
              styleClipboard = structuredClone(style);
              bump((n) => n + 1);
            }}
          >
            Copy style
          </Button>
          <Button size="sm" variant="secondary" disabled={!styleClipboard} onClick={() => styleClipboard && onProp("style", structuredClone(styleClipboard))}>
            Paste style
          </Button>
          <Button size="sm" variant="ghost" className="text-danger" disabled={!hasStyle} onClick={() => onProp("style", {})}>
            Reset all styles
          </Button>
        </div>
        <p className="text-xs text-muted">Reset removes every style override from this block (content is kept). You can undo it.</p>
      </fieldset>
    </div>
  );
}
