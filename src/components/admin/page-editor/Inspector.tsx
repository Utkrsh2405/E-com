"use client";

import { useId, useState } from "react";
import { getBlockDef, type Block } from "@/components/blocks/registry";
import { isContainerType } from "@/components/blocks/tree";
import { DEFAULT_COLORS, type ThemeToken } from "@/lib/pages/theme-shared";
import { Alert, cn } from "@/components/ui";
import { ThemeColorsContext } from "./controls/ColorPicker";
import { BlockPropsContext } from "./fields/env";
import { AdvancedTab } from "./inspector/AdvancedTab";
import { ContentTab } from "./inspector/ContentTab";
import { StyleTab } from "./inspector/StyleTab";
import { DEVICE_LABEL, type Device } from "./inspector/style-model";

export type { Device } from "./inspector/style-model";

type Props = {
  block: Block | null;
  issues: string[];
  onProp: (blockId: string, name: string, value: unknown) => void;
  onStyle: (blockId: string, name: string, value: unknown) => void;
  /** Holds pages:code: may add/change code in CustomCode blocks. Otherwise code is read-only (the server enforces it too). */
  canEditCode?: boolean;
  /** Replace several props in one history step (example insertion). */
  onProps?: (blockId: string, values: Record<string, unknown>) => void;
  /** Canvas device. When not desktop, Style edits to spacing / alignment / text size / columns / gap write style.responsive.<device>. */
  device?: Device;
  /** Current (live) theme colors, used to paint theme swatches. */
  themeColors?: Record<ThemeToken, string>;
};

type TabKey = "content" | "style" | "advanced";
const TABS: { key: TabKey; label: string }[] = [
  { key: "content", label: "Content" },
  { key: "style", label: "Style" },
  { key: "advanced", label: "Advanced" },
];

/** Shopify-style block settings: Content | Style | Advanced tabs. */
export function Inspector({ block, issues, onProp, onStyle, canEditCode = false, onProps, device = "desktop", themeColors = DEFAULT_COLORS }: Props) {
  const [tab, setTab] = useState<TabKey>("content");
  const tabsId = useId();
  if (!block) {
    return <p className="p-6 text-center text-sm text-muted">Select a block in the layers list or on the canvas to edit it.</p>;
  }
  const def = getBlockDef(block.type);
  const blockId = block.id;
  const onKey = (e: React.KeyboardEvent) => {
    const i = TABS.findIndex((t) => t.key === tab);
    const n = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? TABS.length - 1 : null;
    if (n === null) return;
    e.preventDefault();
    const next = TABS[(n + TABS.length) % TABS.length].key;
    setTab(next);
    document.getElementById(`${tabsId}-${next}-tab`)?.focus();
  };
  return (
    <ThemeColorsContext.Provider value={themeColors}>
      <BlockPropsContext.Provider value={block.props}>
        <div className="flex h-full min-h-0 flex-col">
          <div className="border-b border-border px-3 pt-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="truncate text-sm font-semibold text-text">{def?.label ?? `Unknown (${block.type})`}</h2>
              {device !== "desktop" && <span className="shrink-0 rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-text">Editing for {DEVICE_LABEL[device]}</span>}
            </div>
            <div role="tablist" aria-label="Inspector sections" onKeyDown={onKey} className="mt-2 flex gap-1">
              {TABS.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  role="tab"
                  id={`${tabsId}-${t.key}-tab`}
                  aria-selected={tab === t.key}
                  aria-controls={`${tabsId}-${t.key}`}
                  tabIndex={tab === t.key ? 0 : -1}
                  onClick={() => setTab(t.key)}
                  className={cn("-mb-px border-b-2 px-3 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring", tab === t.key ? "border-accent text-text" : "border-transparent text-muted hover:text-text")}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
          <div role="tabpanel" id={`${tabsId}-${tab}`} aria-labelledby={`${tabsId}-${tab}-tab`} className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3">
            {issues.length > 0 && (
              <Alert tone="danger" title="This block has problems">
                <ul className="list-disc space-y-0.5 pl-4">
                  {issues.map((m, i) => (
                    <li key={i}>{m}</li>
                  ))}
                </ul>
              </Alert>
            )}
            {!def && <Alert tone="warning">This block type is not available any more. It will be dropped on save.</Alert>}
            {def && (
              // Keyed by block id so debounced inputs flush into the block they were edited on before the selection changes.
              <div key={blockId} className="space-y-4">
                {tab === "content" && <ContentTab block={block} canEditCode={canEditCode} onProp={onProp} onProps={onProps} />}
                {tab === "style" && <StyleTab block={block} device={device} isContainer={isContainerType(block.type)} onStyle={(n, v) => onStyle(blockId, n, v)} />}
                {tab === "advanced" && <AdvancedTab block={block} onStyle={(n, v) => onStyle(blockId, n, v)} onProp={(n, v) => onProp(blockId, n, v)} />}
              </div>
            )}
          </div>
        </div>
      </BlockPropsContext.Provider>
    </ThemeColorsContext.Provider>
  );
}
