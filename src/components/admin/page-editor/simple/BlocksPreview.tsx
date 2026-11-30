"use client";

import { useEffect, useRef, useState } from "react";
import { BlockRenderer, type Block } from "@/components/blocks/registry";
import { DEFAULT_THEME, themeCss, type ThemeSettings } from "@/lib/pages/theme-shared";
import { cn } from "@/components/ui";
import { FrameHost } from "../canvas/FrameHost";
import { Overlay } from "./Overlay";

const NO_PRODUCTS = { products: {} };

/** Read-only render of a block tree in an iframe at phone or computer width (never touches the page). */
export function BlocksPreview({ blocks, theme = DEFAULT_THEME, device, height = 520 }: { blocks: Block[]; theme?: ThemeSettings; device: "mobile" | "desktop"; height?: number }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [cw, setCw] = useState(0);
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setCw(el.clientWidth));
    ro.observe(el);
    setCw(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  const nominal = device === "mobile" ? 375 : 1280;
  const scale = cw ? Math.min(1, (cw - 8) / nominal) : 1;
  return (
    <div ref={boxRef} className="w-full overflow-hidden bg-surface-muted p-1">
      {cw > 0 && (
        <div className="mx-auto overflow-hidden rounded-md border border-border bg-white" style={{ width: Math.round(nominal * scale), height }}>
          <FrameHost width={nominal} height={height / scale} scale={scale} title={`Preview (${device === "mobile" ? "phone" : "computer"})`}>
            <style>{themeCss(theme)}</style>
            <div className="pointer-events-none">
              <BlockRenderer blocks={blocks} ctx={NO_PRODUCTS} />
            </div>
          </FrameHost>
        </div>
      )}
    </div>
  );
}

/** Modal wrapper with a Phone | Computer switch. */
export function PreviewModal({ title, blocks, theme, onClose, footer }: { title: string; blocks: Block[]; theme?: ThemeSettings; onClose: () => void; footer?: React.ReactNode }) {
  const [device, setDevice] = useState<"mobile" | "desktop">("desktop");
  return (
    <Overlay title={title} onClose={onClose} z={120} size="max-w-5xl" footer={footer}>
      <div className="p-3">
        <div className="mb-2 flex gap-1" role="group" aria-label="Preview size">
          {(["desktop", "mobile"] as const).map((d) => (
            <button
              key={d}
              type="button"
              aria-pressed={device === d}
              onClick={() => setDevice(d)}
              className={cn("rounded-lg border border-border px-3 py-1.5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring", device === d && "border-accent bg-accent-soft")}
            >
              {d === "desktop" ? "On a computer" : "On a phone"}
            </button>
          ))}
        </div>
        {blocks.length ? <BlocksPreview blocks={blocks} theme={theme} device={device} height={480} /> : <p className="p-6 text-center text-sm text-muted">This version is empty.</p>}
      </div>
    </Overlay>
  );
}
