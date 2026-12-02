"use client";

import { useId, useRef } from "react";
import { createPortal } from "react-dom";
import type { Block } from "@/components/blocks/tree";
import { Ico } from "./icons";
import { PickerBody } from "./picker/PickerBody";
import { useModal } from "./useModal";

type Common = {
  /** Block type -> reason it cannot be added right now. */
  disabled?: Record<string, string>;
  canEditCode: boolean;
  onPickType: (type: string) => void;
  onPickTemplate: (blocks: Block[], name: string) => void;
  /** Opens the drag-and-drop section designer. */
  onDesign?: () => void;
};

/** Sidebar "Add" panel: blocks, templates and saved sections as click-or-drag sources. */
export function AddPanel(p: Common) {
  return (
    <div className="h-full min-h-0">
      <PickerBody {...p} draggable compact />
    </div>
  );
}

/** Insert-here dialog (opened from a "+" button): same tabs, click to insert at that position. */
export function BlockPicker({ onClose, ...p }: Common & { onClose: () => void; heading?: string }) {
  const titleId = useId();
  const ref = useRef<HTMLDivElement>(null);
  useModal(ref, onClose);
  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/50 sm:items-center sm:p-6" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={titleId} className="app-scope flex h-[min(90dvh,40rem)] w-full max-w-2xl flex-col overflow-hidden rounded-t-xl border border-border bg-surface! text-text shadow-xl sm:rounded-xl">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <h2 id={titleId} className="text-base font-semibold">
            {p.heading ?? "Add a block"}
          </h2>
          <button type="button" aria-label="Close" onClick={onClose} className="rounded-md p-1.5 text-muted hover:bg-surface-muted hover:text-text">
            <Ico name="x" className="h-5 w-5" />
          </button>
        </div>
        <div className="min-h-0 flex-1">
          <PickerBody
            {...p}
            draggable={false}
            onPickType={(t) => {
              p.onPickType(t);
              onClose();
            }}
            onPickTemplate={(b, n) => {
              p.onPickTemplate(b, n);
              onClose();
            }}
            onDesign={
              p.onDesign &&
              (() => {
                p.onDesign?.();
                onClose();
              })
            }
          />
        </div>
      </div>
    </div>,
    document.body,
  );
}
