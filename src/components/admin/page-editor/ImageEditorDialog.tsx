"use client";

import { useId, useRef } from "react";
import { createPortal } from "react-dom";
import { Alert, Spinner } from "@/components/ui";
import { EditorBody, type EditorMeta, type UploadedImage } from "./image-editor/EditorBody";
import { useEditorImage } from "./image-editor/useEditorImage";
import { Ico } from "./icons";
import { useModal } from "./useModal";

export type { EditorMeta, UploadedImage };

export type ImageEditorDialogProps = {
  /** Same-origin /uploads URL (or a CORS-enabled https URL). */
  src: string;
  alt?: string;
  onClose: () => void;
  /** Receives the rendered Blob. It is never stored in block state: keep only the URL you get from onUploaded. */
  onDone?: (blob: Blob, meta: EditorMeta) => void | Promise<void>;
  /** When given, the result is uploaded via POST /api/media and this is called with the new asset URL. */
  onUploaded?: (res: UploadedImage) => void;
};

/**
 * Client-side image editor on <canvas>: crop (free / presets), rotate, flip, zoom + pan, resize with locked aspect,
 * WebP / JPEG / PNG output with live size estimate, brightness / contrast. Honors EXIF orientation.
 */
export function ImageEditorDialog({ src, alt, onClose, onDone, onUploaded }: ImageEditorDialogProps) {
  const state = useEditorImage(src);
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useModal(ref, onClose);
  return createPortal(
    <div className="fixed inset-0 z-[110] flex items-end justify-center bg-black/60 sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={titleId} className="app-scope flex max-h-[96dvh] w-full max-w-6xl flex-col overflow-hidden rounded-t-xl border border-border bg-surface! text-text shadow-xl sm:rounded-xl">
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
          <h2 id={titleId} className="text-base font-semibold">
            Edit image
          </h2>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-md p-1.5 text-muted hover:bg-surface-muted hover:text-text">
            <Ico name="x" className="h-5 w-5" />
          </button>
        </div>
        {state.status === "loading" && (
          <div className="flex items-center justify-center gap-2 p-16 text-sm text-muted" role="status">
            <Spinner /> Loading image...
          </div>
        )}
        {state.status === "error" && (
          <div className="p-6">
            <Alert tone="danger">{state.message}</Alert>
          </div>
        )}
        {state.status === "ready" && <EditorBody image={state.image} srcName={src.split("?")[0].split("/").pop() ?? "image"} alt={alt} onClose={onClose} onDone={onDone} onUploaded={onUploaded} />}
      </div>
    </div>,
    document.body,
  );
}
