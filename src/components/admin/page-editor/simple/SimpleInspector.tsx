"use client";

import { memo, useState } from "react";
import { getBlockDef, type Block, type FieldSpec } from "@/components/blocks/registry";
import { getSimpleMeta } from "@/components/blocks/simple-meta";
import { DEFAULT_COLORS, type ThemeToken } from "@/lib/pages/theme-shared";
import { Alert, cn } from "@/components/ui";
import { ThemeColorsContext } from "../controls/ColorPicker";
import { BlockPropsContext } from "../fields/env";
import { FieldRenderer } from "../fields/FieldRenderer";
import { Inspector, type Device } from "../Inspector";
import { isObj } from "../util";
import { LookPanel } from "./LookPanel";
import { plainIssues } from "./plain-errors";
import { blockTips } from "./ContentTips";
import { SimpleButtonsField, SimpleImageField, SimpleItemsField, SimpleLinkField, DestinationPicker } from "./SimpleFields";

type OnProp = (blockId: string, name: string, value: unknown) => void;
type Props = {
  block: Block | null;
  issues: string[];
  onProp: OnProp;
  onStyle: (blockId: string, name: string, value: unknown) => void;
  onProps?: (blockId: string, values: Record<string, unknown>) => void;
  canEditCode: boolean;
  device: Device;
  themeColors?: Record<ThemeToken, string>;
  /** Called by the footer "Done" button: the host should deselect the block / close the panel. */
  onDone?: () => void;
};

function visible(f: FieldSpec, props: Record<string, unknown>, all: FieldSpec[]): boolean {
  if (!f.showWhen) return true;
  const ctl = all.find((x) => x.name === f.showWhen!.field);
  return (props[f.showWhen.field] ?? ctl?.default) === f.showWhen.equals;
}

const Field = memo(function Field({ spec, value, blockId, onProp, objectUrl }: { spec: FieldSpec; value: unknown; blockId: string; onProp: OnProp; objectUrl: boolean }) {
  const change = (v: unknown) => onProp(blockId, spec.name, objectUrl ? { ...(isObj(value) ? value : {}), href: v } : v);
  if (spec.kind === "image") return <SimpleImageField spec={spec} value={value} onChange={change} />;
  if (spec.kind === "link") return <SimpleLinkField spec={spec} value={value} onChange={change} />;
  if (spec.kind === "items" && spec.name !== "ctas" && spec.fields?.length) return <SimpleItemsField spec={spec} value={value} onChange={change} />;
  if (spec.kind === "items" && spec.name === "ctas") return <SimpleButtonsField spec={spec} value={value} onChange={change} />;
  if (spec.kind === "url" && (objectUrl || /link|href/i.test(spec.name))) {
    const href = objectUrl ? (isObj(value) && typeof value.href === "string" ? value.href : "") : typeof value === "string" ? value : "";
    return <DestinationPicker label={spec.label} value={href} onChange={change} />;
  }
  return (
    <div className="[&_input]:h-11 [&_input]:text-base [&_textarea]:text-base">
      <FieldRenderer spec={spec} value={value} onChange={change} />
    </div>
  );
});

type Tab = "content" | "look";
const TABS: { id: Tab; label: string }[] = [
  { id: "content", label: "Edit" },
  { id: "look", label: "Style" },
];
const MAX_VISIBLE = 5;

/** Beginner inspector: Edit | Style tabs, "More options" at the bottom of each, and a sticky Done button. */
export const SimpleInspector = memo(function SimpleInspector({ block, issues, onProp, onStyle, onProps, canEditCode, device, themeColors = DEFAULT_COLORS, onDone }: Props) {
  const [tab, setTab] = useState<Tab>("content");
  if (!block) {
    return <p className="p-6 text-center text-sm text-muted">Click any part of your page to change it.</p>;
  }
  const def = getBlockDef(block.type);
  const meta = getSimpleMeta(block.type);
  const title = meta?.name ?? def?.label ?? "Section";
  const curated = meta?.fields ?? [];
  const specs: FieldSpec[] = [];
  const names = new Set<string>();
  if (def) {
    for (const m of curated) {
      const f = def.fields.find((x) => x.name === m.name);
      if (f && visible(f, block.props, def.fields)) {
        specs.push({ ...f, label: m.label ?? f.label, help: m.help ?? f.help });
        names.add(f.name);
      }
    }
    // Unknown types, or curated names that matched nothing, fall back to every field.
    if (!meta || (!specs.length && curated.length)) {
      specs.length = 0;
      names.clear();
      for (const f of def.fields) {
        if (f.kind !== "code" && visible(f, block.props, def.fields)) {
          specs.push(f);
          names.add(f.name);
        }
      }
    }
  }
  const shown = specs.slice(0, MAX_VISIBLE);
  const extra = [...specs.slice(MAX_VISIBLE), ...(def ? def.fields.filter((f) => f.kind !== "code" && !names.has(f.name) && visible(f, block.props, def.fields)) : [])];
  const plain = plainIssues(issues);
  const tips = blockTips(block, themeColors);
  const onTabKey = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const next = tab === "content" ? "look" : "content";
    setTab(next);
    document.getElementById(`si-tab-${next}`)?.focus();
  };
  const summary = "cursor-pointer select-none px-3 py-3 text-sm font-medium text-text focus-visible:outline-2 focus-visible:outline-ring";
  return (
    <ThemeColorsContext.Provider value={themeColors}>
      <BlockPropsContext.Provider value={block.props}>
        <div className="flex h-full min-h-0 flex-col bg-surface" data-tour="inspector">
          <div className="border-b border-border px-4 pt-4">
            <h2 className="truncate text-lg font-semibold text-text">{title}</h2>
            {meta && <p className="mt-0.5 text-[13px] leading-snug text-muted">{meta.description}</p>}
            <div role="tablist" aria-label="Edit this section" className="mt-3 flex" onKeyDown={onTabKey}>
              {TABS.map((t) => (
                <button
                  key={t.id}
                  id={`si-tab-${t.id}`}
                  type="button"
                  role="tab"
                  aria-selected={tab === t.id}
                  aria-controls="si-panel"
                  tabIndex={tab === t.id ? 0 : -1}
                  onClick={() => setTab(t.id)}
                  className={cn("-mb-px flex-1 border-b-2 px-3 py-2.5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none", tab === t.id ? "border-accent text-text" : "border-transparent text-muted hover:text-text")}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
          <div id="si-panel" role="tabpanel" aria-labelledby={`si-tab-${tab}`} className="min-h-0 flex-1 space-y-6 overflow-y-auto p-4">
            {plain.length > 0 && (
              <Alert tone="danger" title="Please fix this before saving">
                <ul className="list-disc space-y-0.5 pl-4">
                  {plain.map((m, i) => (
                    <li key={i}>{m}</li>
                  ))}
                </ul>
              </Alert>
            )}
            {!def && <Alert tone="warning">This kind of section is not available any more. It will be removed when you save.</Alert>}
            {def && (
              <div key={block.id} className="space-y-6">
                <div aria-live="polite" className="flex flex-wrap gap-1.5">
                  {tips.length === 0 ? (
                    <span className="inline-flex items-center rounded-full bg-success-soft px-2.5 py-1 text-xs font-medium text-success">Looks good</span>
                  ) : (
                    tips.map((t) => (
                      <span key={t.id} className="inline-flex items-center rounded-full bg-warning-soft px-2.5 py-1 text-xs font-medium text-warning">
                        {t.text}
                      </span>
                    ))
                  )}
                </div>
                {tab === "content" && (
                  <>
                    {shown.length ? (
                      shown.map((f) => <Field key={f.name} spec={f} value={block.props[f.name]} blockId={block.id} onProp={onProp} objectUrl={f.kind === "url" && isObj(def.defaults?.[f.name])} />)
                    ) : (
                      <p className="rounded-xl border border-dashed border-border-strong px-3 py-6 text-center text-sm text-muted">There is nothing to type here. Open the Style tab to change how it looks.</p>
                    )}
                    {extra.length > 0 && (
                      <details className="rounded-xl border border-border">
                        <summary className={summary}>More options</summary>
                        <div className="space-y-5 border-t border-border p-3">
                          {extra.map((f) => (
                            <Field key={f.name} spec={f} value={block.props[f.name]} blockId={block.id} onProp={onProp} objectUrl={f.kind === "url" && isObj(def.defaults?.[f.name])} />
                          ))}
                        </div>
                      </details>
                    )}
                  </>
                )}
                {tab === "look" && (
                  <>
                    <LookPanel block={block} colors={themeColors} onStyle={(n, v) => onStyle(block.id, n, v)} />
                    <details className="rounded-xl border border-border">
                      <summary className={summary}>More options: fine tuning</summary>
                      <div className="h-[34rem] border-t border-border">
                        <Inspector block={block} issues={[]} onProp={onProp} onStyle={onStyle} onProps={onProps} canEditCode={canEditCode} device={device} themeColors={themeColors} />
                      </div>
                    </details>
                  </>
                )}
              </div>
            )}
          </div>
          <div className="flex items-center justify-between gap-3 border-t border-border bg-surface px-4 py-3">
            <p className="text-xs text-muted">Changes save automatically.</p>
            <button type="button" onClick={() => onDone?.()} className="inline-flex h-10 items-center rounded-lg bg-accent px-5 text-sm font-semibold text-accent-foreground hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
              Done
            </button>
          </div>
        </div>
      </BlockPropsContext.Provider>
    </ThemeColorsContext.Provider>
  );
});
