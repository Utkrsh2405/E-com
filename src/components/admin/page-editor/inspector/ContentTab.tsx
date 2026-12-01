"use client";

import { memo, useCallback } from "react";
import { getBlockDef, type Block, type FieldSpec } from "@/components/blocks/registry";
import dynamic from "next/dynamic";
import { FieldRenderer } from "../fields/FieldRenderer";
import { WidthUnitField } from "../fields/SpecialFields";
import { isObj } from "../util";

const CodeField = dynamic(() => import("../fields/CodeField").then((m) => m.CodeField), {
  loading: () => <div aria-hidden className="h-64 animate-pulse rounded-md bg-surface" />,
});

type OnProp = (blockId: string, name: string, value: unknown) => void;

const FieldRow = memo(function FieldRow({ spec, value, blockId, onChange, objectUrl }: { spec: FieldSpec; value: unknown; blockId: string; onChange: OnProp; objectUrl?: boolean }) {
  const change = useCallback(
    (v: unknown) => onChange(blockId, spec.name, objectUrl ? { ...(isObj(value) ? value : {}), href: v } : v),
    [onChange, blockId, spec.name, objectUrl, value],
  );
  const shown = objectUrl ? (isObj(value) && typeof value.href === "string" ? value.href : "") : value;
  return <FieldRenderer spec={spec} value={shown} onChange={change} />;
});

/** showWhen uses the controlling field's current value, falling back to its declared default. */
function visible(f: FieldSpec, props: Record<string, unknown>, all: FieldSpec[]): boolean {
  if (!f.showWhen) return true;
  const ctl = all.find((x) => x.name === f.showWhen!.field);
  const cur = props[f.showWhen.field] ?? ctl?.default;
  return cur === f.showWhen.equals;
}

export function ContentTab({
  block,
  canEditCode,
  onProp,
  onProps,
}: {
  block: Block;
  canEditCode: boolean;
  onProp: OnProp;
  onProps?: (blockId: string, values: Record<string, unknown>) => void;
}) {
  const def = getBlockDef(block.type);
  if (!def) return null;
  const hasWidthPair = def.fields.some((f) => f.name === "widthMode") && def.fields.some((f) => f.name === "width");
  const rendered: React.ReactNode[] = [];
  for (const f of def.fields) {
    if (!visible(f, block.props, def.fields)) continue;
    if (f.kind === "code") {
      rendered.push(
        <CodeField
          key={f.name}
          values={{ html: block.props.html as string, css: block.props.css as string, js: block.props.js as string }}
          readOnly={!canEditCode}
          onChange={(name, v) => onProp(block.id, name, v)}
          onReplaceAll={(v) => (onProps ? onProps(block.id, v) : Object.entries(v).forEach(([k, x]) => onProp(block.id, k, x)))}
        />,
      );
      continue;
    }
    if (hasWidthPair && f.name === "width") continue;
    if (hasWidthPair && f.name === "widthMode") {
      const w = block.props.width;
      rendered.push(
        <WidthUnitField
          key="width-unit"
          mode={typeof block.props.widthMode === "string" ? block.props.widthMode : "auto"}
          width={typeof w === "number" ? w : 100}
          onMode={(m) => onProp(block.id, "widthMode", m)}
          onWidth={(n) => onProp(block.id, "width", n)}
        />,
      );
      continue;
    }
    const objectUrl = f.kind === "url" && isObj(def.defaults?.[f.name]);
    rendered.push(<FieldRow key={f.name} spec={f} value={block.props[f.name]} blockId={block.id} onChange={onProp} objectUrl={objectUrl} />);
  }
  if (!rendered.length) return <p className="text-sm text-muted">This block has no content settings. Use the Style tab to adjust its appearance.</p>;
  return <>{rendered}</>;
}
