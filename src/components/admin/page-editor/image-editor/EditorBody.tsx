"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, Button } from "@/components/ui";
import { MAX_UPLOAD_BYTES } from "../util";
import { CropStage } from "./CropStage";
import { EditorSidebar } from "./EditorSidebar";
import {
  ASPECT_PRESETS,
  FORMAT_EXT,
  IDENTITY,
  MAX_OUTPUT_PIXELS,
  MAX_SIDE,
  NO_ADJUST,
  PREVIEW_SIDE,
  baseName,
  cropForAspect,
  drawWork,
  encodeCanvas,
  rotatedSize,
  type Format,
  type Rect,
  type Xform,
} from "./pipeline";
import { uploadMedia } from "./upload";
import type { LoadedImage } from "./useEditorImage";

export type EditorMeta = { width: number; height: number; type: string; bytes: number };
export type UploadedImage = { id: string; url: string; width: number; height: number };

type Props = {
  image: LoadedImage;
  srcName: string;
  alt?: string;
  onClose: () => void;
  onDone?: (blob: Blob, meta: EditorMeta) => void | Promise<void>;
  onUploaded?: (res: UploadedImage) => void;
};

const clampSide = (n: number) => Math.min(MAX_SIDE, Math.max(1, Math.round(n)));

export function EditorBody({ image, srcName, alt, onClose, onDone, onUploaded }: Props) {
  const { bitmap } = image;
  const [xf, setXf] = useState<Xform>(IDENTITY);
  const [aspectKey, setAspectKey] = useState("free");
  const ratio = ASPECT_PRESETS.find((a) => a.key === aspectKey)?.ratio ?? null;
  const work = rotatedSize(bitmap.width, bitmap.height, xf.rot);
  const [crop, setCrop] = useState<Rect>({ x: 0, y: 0, w: bitmap.width, h: bitmap.height });
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [size, setSize] = useState<{ w: number | null; h: number | null; lock: boolean }>({ w: null, h: null, lock: true });
  const [format, setFormat] = useState<Format>("webp");
  const [quality, setQuality] = useState(0.82);
  const [adjust, setAdjust] = useState(NO_ADJUST);
  const [est, setEst] = useState<{ key: string; bytes: number | null; note?: string }>({ key: "", bytes: null });
  const [saving, setSaving] = useState<{ phase: "render" | "upload"; pct: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const preview = useRef<HTMLCanvasElement>(null);
  const abortRef = useRef<(() => void) | null>(null);
  useEffect(() => () => abortRef.current?.(), []);

  // Output dimensions derived from the crop, with optional numeric overrides.
  const out = useMemo(() => {
    const cw = Math.max(1, Math.round(crop.w));
    const ch = Math.max(1, Math.round(crop.h));
    const w = size.w ?? cw;
    const h = size.lock ? (w * ch) / cw : (size.h ?? ch);
    return { w: clampSide(w), h: clampSide(h) };
  }, [crop, size]);

  // Preview of the whole transformed image (downscaled for memory).
  useEffect(() => {
    const c = preview.current;
    if (!c) return;
    const pv = Math.min(1, PREVIEW_SIDE / Math.max(work.w, work.h));
    const raf = requestAnimationFrame(() => {
      try {
        drawWork(c, bitmap, xf, { x: 0, y: 0, w: work.w, h: work.h }, work.w * pv, work.h * pv, adjust);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Preview failed");
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [bitmap, xf, work.w, work.h, adjust]);

  // Live size estimate: really encodes the output (debounced) and reports its byte size.
  const estKey = JSON.stringify([xf, crop, out, adjust, format, format === "png" ? 0 : quality]);
  const estimate = { bytes: est.bytes, busy: est.key !== estKey, note: est.note };
  useEffect(() => {
    let alive = true;
    const t = setTimeout(async () => {
      if (out.w * out.h > MAX_OUTPUT_PIXELS) {
        if (alive) setEst({ key: estKey, bytes: null, note: "too large to estimate" });
        return;
      }
      try {
        const c = document.createElement("canvas");
        drawWork(c, bitmap, xf, crop, out.w, out.h, adjust, format === "jpeg");
        const blob = await encodeCanvas(c, format, quality);
        c.width = c.height = 0;
        if (alive) setEst({ key: estKey, bytes: blob?.size ?? null, note: blob ? undefined : "format not supported" });
      } catch {
        if (alive) setEst({ key: estKey, bytes: null, note: "unavailable" });
      }
    }, 400);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [bitmap, xf, crop, out, adjust, format, quality, estKey]);

  const resetCrop = useCallback((w: number, h: number, r: number | null) => {
    setCrop(cropForAspect(w, h, r));
    setSize((s) => ({ ...s, w: null, h: null }));
    setPan({ x: 0, y: 0 });
  }, []);

  const rotate = (dir: 1 | -1) => {
    const rot = ((xf.rot + dir + 4) % 4) as Xform["rot"];
    setXf({ ...xf, rot });
    const d = rotatedSize(bitmap.width, bitmap.height, rot);
    resetCrop(d.w, d.h, ratio);
  };
  const flip = (axis: "h" | "v") => {
    setXf((x) => (axis === "h" ? { ...x, flipH: !x.flipH } : { ...x, flipV: !x.flipV }));
    setCrop((c) => (axis === "h" ? { ...c, x: work.w - c.x - c.w } : { ...c, y: work.h - c.y - c.h }));
  };
  const setAspect = (key: string) => {
    setAspectKey(key);
    const r = ASPECT_PRESETS.find((a) => a.key === key)?.ratio ?? null;
    if (r) setCrop((c) => {
      // Re-fit the current crop to the new ratio around its center.
      const cx = c.x + c.w / 2;
      const cy = c.y + c.h / 2;
      let w = Math.min(c.w, work.w);
      let h = w / r;
      if (h > work.h) {
        h = work.h;
        w = h * r;
      }
      return { x: Math.min(Math.max(0, cx - w / 2), work.w - w), y: Math.min(Math.max(0, cy - h / 2), work.h - h), w, h };
    });
    setSize((s) => ({ ...s, w: null, h: null }));
  };
  const reset = () => {
    setXf(IDENTITY);
    setAspectKey("free");
    setAdjust(NO_ADJUST);
    setZoom(1);
    setFormat("webp");
    setQuality(0.82);
    resetCrop(bitmap.width, bitmap.height, null);
  };

  const save = async () => {
    setError(null);
    abortRef.current?.();
    setSaving({ phase: "render", pct: 0 });
    try {
      if (out.w * out.h > MAX_OUTPUT_PIXELS) throw new Error("The output is too large. Reduce the width or height.");
      const c = document.createElement("canvas");
      drawWork(c, bitmap, xf, crop, out.w, out.h, adjust, format === "jpeg");
      const blob = await encodeCanvas(c, format, quality);
      c.width = c.height = 0;
      if (!blob) throw new Error("This browser could not encode that format. Try JPEG or PNG.");
      if (blob.size > MAX_UPLOAD_BYTES) throw new Error("The result is over the 10MB upload limit. Reduce the size or quality.");
      const meta: EditorMeta = { width: out.w, height: out.h, type: blob.type, bytes: blob.size };
      await onDone?.(blob, meta);
      if (onUploaded) {
        setSaving({ phase: "upload", pct: 0 });
        const file = new File([blob], `${baseName(srcName)}-edited.${FORMAT_EXT[format]}`, { type: blob.type });
        const up = uploadMedia(file, { folder: "/", altText: alt, onProgress: (pct) => setSaving({ phase: "upload", pct }) });
        abortRef.current = up.abort;
        const res = await up.promise;
        abortRef.current = null;
        onUploaded({ ...res, width: out.w, height: out.h });
      }
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save the image.");
      setSaving(null);
    }
  };

  const overLimit = estimate.bytes !== null && estimate.bytes > MAX_UPLOAD_BYTES;
  return (
    <>
      <div className="grid grid-cols-1 min-h-0 flex-1 gap-4 overflow-y-auto p-4 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="min-w-0 space-y-2">
          {image.downscaled && <Alert tone="warning">This image was larger than {MAX_SIDE}px and was scaled down before editing.</Alert>}
          <CropStage ww={work.w} wh={work.h} previewRef={preview} crop={crop} onCrop={setCrop} ratio={ratio} zoom={zoom} pan={pan} onPan={setPan} />
          <p className="text-xs text-muted">
            Crop: {Math.round(crop.w)} x {Math.round(crop.h)} px. Drag the box or its handles. Drag the background to pan when zoomed in.
          </p>
        </div>
        <EditorSidebar
          aspectKey={aspectKey}
          onAspect={setAspect}
          onRotate={rotate}
          onFlip={flip}
          zoom={zoom}
          onZoom={setZoom}
          outW={out.w}
          outH={out.h}
          lock={size.lock}
          onLock={(lock) => setSize((s) => ({ ...s, lock, w: s.w ?? out.w, h: s.h ?? out.h }))}
          onSize={(dim, v) => setSize((s) => (dim === "w" ? { ...s, w: clampSide(v), h: s.lock ? null : (s.h ?? out.h) } : { ...s, h: clampSide(v), w: s.lock ? Math.round((v * crop.w) / crop.h) : (s.w ?? out.w) }))}
          format={format}
          onFormat={setFormat}
          quality={quality}
          onQuality={setQuality}
          brightness={adjust.brightness}
          contrast={adjust.contrast}
          onAdjust={(a) => setAdjust((x) => ({ ...x, ...a }))}
          original={{ w: image.naturalW, h: image.naturalH, bytes: image.bytes }}
          estimate={estimate}
          onReset={reset}
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3">
        <div aria-live="polite" className="min-w-0 text-sm">
          {error ? <span role="alert" className="text-danger">{error}</span> : saving ? <span className="text-muted">{saving.phase === "render" ? "Rendering..." : `Uploading ${saving.pct}%`}</span> : null}
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={() => void save()} disabled={!!saving || overLimit || estimate.busy}>
            {onUploaded ? "Save as new image" : "Apply"}
          </Button>
        </div>
      </div>
    </>
  );
}
