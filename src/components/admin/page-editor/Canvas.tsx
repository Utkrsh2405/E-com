"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { RenderCtx } from "@/components/blocks/registry";
import type { Block } from "@/components/blocks/tree";
import { CanvasSkeleton } from "./canvas/CanvasSkeleton";
import { CanvasStage } from "./canvas/CanvasStage";
import { FrameHost } from "./canvas/FrameHost";
import type { DropSpot } from "./dnd/geometry";
import type { BlockOps } from "./useBlockOps";
import type { Selection } from "./useSelection";

export type Device = "desktop" | "tablet" | "mobile";
/** Percent (50-150) or "fit" (scale down to fit the pane). */
export type Zoom = number | "fit";

export const ZOOM_MIN = 50;
export const ZOOM_MAX = 150;
export const DEVICE_WIDTHS: Record<Device, number> = { desktop: 1280, tablet: 768, mobile: 375 };
const PAD = 16;

type Props = {
  tree: Block[];
  display: Block[];
  ctx: RenderCtx;
  sel: Selection;
  ops: BlockOps;
  errorIds: Set<string>;
  lockedIds: ReadonlySet<string>;
  device: Device;
  zoom: Zoom;
  preview: boolean;
  /** Extra nodes rendered inside the frame (e.g. theme CSS variables for the live preview). */
  frameHead?: ReactNode;
  onAddAt: (spot: DropSpot) => void;
  onStarter?: () => void;
  onSetProp: (id: string, name: string, value: unknown) => void;
  onSetProps: (id: string, values: Record<string, unknown>, key?: string) => void;
  onFrameDoc: (doc: Document | null) => void;
};

/** Virtual width, scale and visible height of the previewed device inside a pane of `cw` x `ch` pixels. */
export function frameGeometry(device: Device, zoom: Zoom, cw: number, ch: number) {
  const avail = Math.max(240, cw - PAD * 2);
  const nominal = DEVICE_WIDTHS[device];
  let scale: number;
  let width: number;
  if (device === "desktop") {
    if (zoom === "fit") {
      width = avail >= nominal ? avail : nominal;
      scale = avail / width;
    } else {
      scale = zoom / 100;
      width = Math.max(320, avail / scale);
    }
  } else {
    width = nominal;
    scale = zoom === "fit" ? Math.min(1, avail / nominal) : zoom / 100;
  }
  return { width, scale, height: Math.max(200, ch - PAD * 2) };
}

export const Canvas = memo(function Canvas({ tree, display, ctx, sel, ops, errorIds, lockedIds, device, zoom, preview, frameHead, onAddAt, onStarter, onSetProp, onSetProps, onFrameDoc }: Props) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ cw: number; ch: number } | null>(null);
  const [ready, setReady] = useState(false);
  const frameDocChanged = useCallback(
    (d: Document | null) => {
      setReady(!!d);
      onFrameDoc(d);
    },
    [onFrameDoc],
  );

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ cw: el.clientWidth, ch: el.clientHeight }));
    ro.observe(el);
    setSize({ cw: el.clientWidth, ch: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  const g = useMemo(() => (size ? frameGeometry(device, zoom, size.cw, size.ch) : null), [size, device, zoom]);

  return (
    <div ref={boxRef} className="h-full overflow-auto bg-surface-muted" style={{ padding: PAD }}>
      {g && (
        <div
          className="relative mx-auto overflow-hidden rounded-lg border border-border bg-white shadow-sm transition-[width] duration-200"
          style={{ width: Math.round(g.width * g.scale), height: g.height }}
          data-device={device}
        >
          <FrameHost width={g.width} height={g.height / g.scale} scale={g.scale} title={`Page preview (${device})`} onDoc={frameDocChanged}>
            {frameHead}
            <CanvasStage
              tree={tree}
              display={display}
              ctx={ctx}
              sel={sel}
              ops={ops}
              errorIds={errorIds}
              lockedIds={lockedIds}
              preview={preview}
              onAddAt={onAddAt}
              onStarter={onStarter}
              onSetProp={onSetProp}
              onSetProps={onSetProps}
            />
          </FrameHost>
          <CanvasSkeleton ready={ready} />
        </div>
      )}
      {!g && (
        <div className="mx-auto max-w-3xl">
          <div className="relative h-[70vh] overflow-hidden rounded-lg border border-border bg-surface">
            <CanvasSkeleton ready={false} />
          </div>
        </div>
      )}
    </div>
  );
});
