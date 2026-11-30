"use client";

import { memo, useState, type CSSProperties } from "react";
import { findLocation, flatten, isContainerType, type Block } from "@/components/blocks/tree";
import type { DropSpot } from "../dnd/geometry";
import { niceName } from "../simple/outline";
import { FloatingToolbar, type ToolbarActions } from "./FloatingToolbar";
import { ImageTools } from "./ImageTools";
import { Icon } from "./icons";
import type { Indicator } from "./locate";
import type { RectMap } from "./useBlockRects";

export type DropFeedback = { indicator: Indicator; ok: boolean; label: string; x: number; y: number };

type Props = {
  root: HTMLElement;
  tree: Block[];
  rects: RectMap;
  rootWidth: number;
  selectedIds: string[];
  primary: string | null;
  hoverId: string | null;
  errorIds: Set<string>;
  lockedIds: ReadonlySet<string>;
  drop: DropFeedback | null;
  dragging: boolean;
  editing: boolean;
  onAddAt: (spot: DropSpot) => void;
  toolbarFor: (id: string) => ToolbarActions;
  onProps: (id: string, values: Record<string, unknown>, key?: string) => void;
};

const ACCENT = "#4f46e5";
const label = (type: string) => niceName(type);

const frame = (r: { left: number; top: number; width: number; height: number }, extra: CSSProperties): CSSProperties => ({
  position: "absolute",
  left: r.left,
  top: r.top,
  width: r.width,
  height: r.height,
  pointerEvents: "none",
  boxSizing: "border-box",
  ...extra,
});

const chip: CSSProperties = { position: "absolute", font: "600 11px/1 system-ui,sans-serif", color: "#fff", padding: "4px 7px", whiteSpace: "nowrap", pointerEvents: "none", borderRadius: "0 0 6px 0" };

function InsertStrip({ y, width, onClick }: { y: number; width: number; onClick: () => void }) {
  const [hot, setHot] = useState(false);
  return (
    <div onPointerEnter={() => setHot(true)} onPointerLeave={() => setHot(false)} style={{ position: "absolute", left: 0, top: y - 7, width, height: 14, pointerEvents: "auto", zIndex: 9000 }}>
      {hot && (
        <>
          <div style={{ position: "absolute", left: 0, right: 0, top: 6, height: 2, background: ACCENT, opacity: 0.7 }} />
          <button
            type="button"
            aria-label="Add a section here"
            title="Add a section here"
            onClick={(e) => {
              e.stopPropagation();
              onClick();
            }}
            style={{ position: "absolute", left: "50%", top: -2, transform: "translateX(-50%)", width: 18, height: 18, borderRadius: 9999, border: 0, background: ACCENT, color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", padding: 0, boxShadow: "0 2px 6px rgba(0,0,0,.3)" }}
          >
            <Icon name="plus" style={{ width: 12, height: 12 }} />
          </button>
        </>
      )}
    </div>
  );
}

/** Outlines, chips, toolbar, insert buttons, drop indicators and image tools, drawn over the canvas (frame coordinates). */
export const SelectionOverlay = memo(function SelectionOverlay(p: Props) {
  const { rects, tree, root } = p;
  const flat = flatten(tree);
  const byId = new Map(flat.map((b) => [b.id, b]));
  const primaryBlock = p.primary ? byId.get(p.primary) : undefined;
  const primaryRect = p.primary ? rects.get(p.primary) : undefined;
  const hoverRect = p.hoverId && p.hoverId !== p.primary ? rects.get(p.hoverId) : undefined;
  const hoverBlock = p.hoverId ? byId.get(p.hoverId) : undefined;

  // Insert strips between top-level blocks (+ before the first / after the last).
  const tops = tree.map((b) => ({ id: b.id, r: rects.get(b.id) })).filter((x): x is { id: string; r: NonNullable<typeof x.r> } => !!x.r);

  const tbWidth = 330;
  const tb = primaryRect && primaryBlock ? { left: Math.max(4, Math.min(primaryRect.left, p.rootWidth - tbWidth)), top: primaryRect.top >= 40 ? primaryRect.top - 36 : primaryRect.top + 6 } : null;
  const loc = primaryBlock ? findLocation(tree, primaryBlock.id) : null;
  const isImage = primaryBlock?.type === "Image";

  return (
    <div aria-hidden={false} style={{ position: "absolute", inset: 0, pointerEvents: "none", zIndex: 9000, overflow: "visible" }}>
      {/* hover */}
      {p.editing && hoverRect && hoverBlock && !p.dragging && (
        <>
          <div style={frame(hoverRect, { outline: "1px solid #818cf8", outlineOffset: -1 })} />
          <div style={{ ...chip, left: hoverRect.left, top: hoverRect.top, background: "#6366f1" }}>{label(hoverBlock.type)}</div>
        </>
      )}

      {/* errors + locks + multi-selection */}
      {p.editing &&
        [...p.errorIds].map((id) => {
          const r = rects.get(id);
          return r && !p.selectedIds.includes(id) ? <div key={`e${id}`} style={frame(r, { outline: "2px solid #ef4444", outlineOffset: -2 })} /> : null;
        })}
      {p.editing &&
        [...p.lockedIds].map((id) => {
          const r = rects.get(id);
          return r ? (
            <div key={`l${id}`} style={{ position: "absolute", left: r.left + r.width - 24, top: r.top + 4, width: 20, height: 20, borderRadius: 4, background: "rgba(17,24,39,.75)", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", pointerEvents: "none" }}>
              <Icon name="lock" style={{ width: 12, height: 12 }} />
            </div>
          ) : null;
        })}
      {p.editing &&
        p.selectedIds.map((id) => {
          const r = rects.get(id);
          if (!r) return null;
          const main = id === p.primary;
          return <div key={`s${id}`} style={frame(r, { outline: `2px ${main ? "solid" : "dashed"} ${ACCENT}`, outlineOffset: -2, background: main ? "transparent" : "rgba(79,70,229,.06)" })} />;
        })}
      {p.editing && primaryRect && primaryBlock && (
        <div style={{ ...chip, left: primaryRect.left, top: primaryRect.top, background: p.errorIds.has(primaryBlock.id) ? "#dc2626" : ACCENT, display: tb && tb.top > primaryRect.top ? "none" : "block" }}>
          {label(primaryBlock.type)}
          {p.errorIds.has(primaryBlock.id) ? " - needs attention" : ""}
        </div>
      )}

      {/* toolbar */}
      {p.editing && tb && primaryBlock && (
        <FloatingToolbar
          label={label(primaryBlock.type)}
          left={tb.left}
          top={tb.top}
          locked={p.lockedIds.has(primaryBlock.id)}
          hasParent={!!loc?.parentId}
          multi={p.selectedIds.length}
          actions={p.toolbarFor(primaryBlock.id)}
        />
      )}

      {/* image resize + focal point */}
      {p.editing && isImage && primaryBlock && primaryRect && p.selectedIds.length === 1 && !p.dragging && (
        <ImageTools block={primaryBlock} root={root} blockBox={primaryRect} locked={p.lockedIds.has(primaryBlock.id)} onProps={p.onProps} />
      )}

      {/* insertion + buttons */}
      {p.editing && !p.dragging && (
        <>
          {tops.length > 0 && <InsertStrip y={tops[0].r.top + 1} width={p.rootWidth} onClick={() => p.onAddAt({ parentId: null, index: 0 })} />}
          {tops.map((t) => (
            <InsertStrip key={t.id} y={t.r.top + t.r.height} width={p.rootWidth} onClick={() => p.onAddAt({ parentId: null, index: tree.findIndex((b) => b.id === t.id) + 1 })} />
          ))}
          {flat
            .filter((b) => isContainerType(b.type) && !(b.children?.length ?? 0))
            .map((b) => {
              const r = rects.get(b.id);
              if (!r) return null;
              return (
                <button
                  key={`add${b.id}`}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    p.onAddAt({ parentId: b.id, index: 0 });
                  }}
                  style={{ position: "absolute", left: r.left + r.width / 2, top: r.top + r.height / 2, transform: "translate(-50%,-50%)", pointerEvents: "auto", display: "inline-flex", alignItems: "center", gap: 4, border: `1px dashed ${ACCENT}`, background: "#eef2ff", color: ACCENT, font: "600 12px/1 system-ui,sans-serif", padding: "7px 12px", borderRadius: 8, cursor: "pointer" }}
                >
                  <Icon name="plus" style={{ width: 14, height: 14 }} />
                  Add a section
                </button>
              );
            })}
        </>
      )}

      {/* drop feedback */}
      {p.drop && (
        <>
          {p.drop.indicator.box && <div style={frame(p.drop.indicator.box, { outline: `2px dashed ${p.drop.ok ? ACCENT : "#dc2626"}`, outlineOffset: -2, background: p.drop.ok ? "rgba(79,70,229,.08)" : "rgba(220,38,38,.08)" })} />}
          {p.drop.indicator.line && <div style={frame(p.drop.indicator.line, { background: p.drop.ok ? ACCENT : "#dc2626", borderRadius: 2, boxShadow: "0 0 0 2px rgba(255,255,255,.6)" })} />}
          <div style={{ position: "absolute", left: Math.min(p.drop.x + 14, Math.max(0, p.rootWidth - 200)), top: p.drop.y + 16, background: p.drop.ok ? "#111827" : "#b91c1c", color: "#fff", font: "600 11px/1.2 system-ui,sans-serif", padding: "5px 8px", borderRadius: 6, maxWidth: 240, pointerEvents: "none", zIndex: 10002 }}>
            {p.drop.label}
          </div>
        </>
      )}
    </div>
  );
});
