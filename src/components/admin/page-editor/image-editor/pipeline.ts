/**
 * Client-side image pipeline helpers (canvas based). Pure math is exported separately so it can be unit tested;
 * everything touching the DOM is guarded and only used from client components.
 */

export const MAX_SIDE = 8000;
/** Largest output we are willing to render (pixels), to protect memory. */
export const MAX_OUTPUT_PIXELS = 40_000_000;
export const PREVIEW_SIDE = 1600;

export type Format = "webp" | "jpeg" | "png";
export const FORMAT_MIME: Record<Format, string> = { webp: "image/webp", jpeg: "image/jpeg", png: "image/png" };
export const FORMAT_EXT: Record<Format, string> = { webp: "webp", jpeg: "jpg", png: "png" };

export type Rect = { x: number; y: number; w: number; h: number };
export type Xform = { rot: 0 | 1 | 2 | 3; flipH: boolean; flipV: boolean };
export const IDENTITY: Xform = { rot: 0, flipH: false, flipV: false };

export const ASPECT_PRESETS: { key: string; label: string; ratio: number | null }[] = [
  { key: "free", label: "Free", ratio: null },
  { key: "1:1", label: "1:1", ratio: 1 },
  { key: "4:3", label: "4:3", ratio: 4 / 3 },
  { key: "16:9", label: "16:9", ratio: 16 / 9 },
  { key: "3:2", label: "3:2", ratio: 3 / 2 },
  { key: "21:9", label: "21:9", ratio: 21 / 9 },
  { key: "3:4", label: "3:4", ratio: 3 / 4 },
  { key: "9:16", label: "9:16", ratio: 9 / 16 },
];

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

export function rotatedSize(w: number, h: number, rot: number): { w: number; h: number } {
  return rot % 2 === 1 ? { w: h, h: w } : { w, h };
}

/** Largest size that fits within max (never upscales). 0 / undefined max = unlimited. */
export function fitWithin(w: number, h: number, maxW: number, maxH: number): { w: number; h: number } {
  const sw = maxW > 0 ? maxW / w : Infinity;
  const sh = maxH > 0 ? maxH / h : Infinity;
  const s = Math.min(1, sw, sh);
  return { w: Math.max(1, Math.round(w * s)), h: Math.max(1, Math.round(h * s)) };
}

/** Centered crop of the given ratio filling the image (null ratio = whole image). */
export function cropForAspect(ww: number, wh: number, ratio: number | null): Rect {
  if (!ratio) return { x: 0, y: 0, w: ww, h: wh };
  let w = ww;
  let h = w / ratio;
  if (h > wh) {
    h = wh;
    w = h * ratio;
  }
  return { x: (ww - w) / 2, y: (wh - h) / 2, w, h };
}

export type Handle = "move" | "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

/** Applies a drag of `handle` by (dx, dy) in image coordinates, keeping the box inside the image and (optionally) at `ratio`. */
export function dragCrop(start: Rect, handle: Handle, dx: number, dy: number, ww: number, wh: number, ratio: number | null, minSize = 16): Rect {
  if (handle === "move") {
    return { ...start, x: clamp(start.x + dx, 0, ww - start.w), y: clamp(start.y + dy, 0, wh - start.h) };
  }
  let l = start.x;
  let t = start.y;
  let r = start.x + start.w;
  let b = start.y + start.h;
  const hasW = handle.includes("w");
  const hasE = handle.includes("e");
  const hasN = handle.includes("n");
  const hasS = handle.includes("s");
  if (hasW) l = clamp(l + dx, 0, r - minSize);
  if (hasE) r = clamp(r + dx, l + minSize, ww);
  if (hasN) t = clamp(t + dy, 0, b - minSize);
  if (hasS) b = clamp(b + dy, t + minSize, wh);
  if (!ratio) return { x: l, y: t, w: r - l, h: b - t };

  let w = r - l;
  let h = b - t;
  if (w / h > ratio) w = h * ratio;
  else h = w / ratio;
  const cx = start.x + start.w / 2;
  const cy = start.y + start.h / 2;
  // Maximum size allowed by the image bounds from the fixed anchor.
  const maxW = hasW ? start.x + start.w : hasE ? ww - start.x : 2 * Math.min(cx, ww - cx);
  const maxH = hasN ? start.y + start.h : hasS ? wh - start.y : 2 * Math.min(cy, wh - cy);
  const fit = Math.min(1, maxW / w, maxH / h);
  w *= fit;
  h *= fit;
  const minW = Math.max(minSize, minSize * ratio);
  if (w < minW) {
    w = minW;
    h = w / ratio;
  }
  const x = hasW ? start.x + start.w - w : hasE ? start.x : cx - w / 2;
  const y = hasN ? start.y + start.h - h : hasS ? start.y : cy - h / 2;
  return { x: clamp(x, 0, Math.max(0, ww - w)), y: clamp(y, 0, Math.max(0, wh - h)), w, h };
}

/* ---------- transform matrices: x' = a*x + c*y + e, y' = b*x + d*y + f ---------- */
type Mat = [number, number, number, number, number, number];
const mul = (A: Mat, B: Mat): Mat => [
  A[0] * B[0] + A[2] * B[1],
  A[1] * B[0] + A[3] * B[1],
  A[0] * B[2] + A[2] * B[3],
  A[1] * B[2] + A[3] * B[3],
  A[0] * B[4] + A[2] * B[5] + A[4],
  A[1] * B[4] + A[3] * B[5] + A[5],
];

/** Matrix mapping source-bitmap coordinates to "work" coordinates (flip first, then rotate clockwise by rot * 90deg). */
export function sourceToWork(w: number, h: number, x: Xform): Mat {
  const fx = x.flipH ? -1 : 1;
  const fy = x.flipV ? -1 : 1;
  const F: Mat = [fx, 0, 0, fy, x.flipH ? w : 0, x.flipV ? h : 0];
  const R: Mat[] = [
    [1, 0, 0, 1, 0, 0],
    [0, 1, -1, 0, h, 0],
    [-1, 0, 0, -1, w, h],
    [0, -1, 1, 0, 0, w],
  ];
  return mul(R[x.rot], F);
}

export type Adjust = { brightness: number; contrast: number };
export const NO_ADJUST: Adjust = { brightness: 100, contrast: 100 };

export function canvasFilterSupported(): boolean {
  return typeof CanvasRenderingContext2D !== "undefined" && "filter" in CanvasRenderingContext2D.prototype;
}

/** Draws `srcRect` (work coordinates) of the transformed bitmap into a dstW x dstH canvas. */
export function drawWork(canvas: HTMLCanvasElement, bitmap: ImageBitmap, x: Xform, srcRect: Rect, dstW: number, dstH: number, adjust: Adjust = NO_ADJUST, opaque = false) {
  canvas.width = Math.max(1, Math.round(dstW));
  canvas.height = Math.max(1, Math.round(dstH));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available in this browser");
  if (opaque) {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  if ((adjust.brightness !== 100 || adjust.contrast !== 100) && canvasFilterSupported()) {
    ctx.filter = `brightness(${clamp(Math.round(adjust.brightness), 0, 200)}%) contrast(${clamp(Math.round(adjust.contrast), 0, 200)}%)`;
  }
  ctx.setTransform(canvas.width / srcRect.w, 0, 0, canvas.height / srcRect.h, 0, 0);
  ctx.translate(-srcRect.x, -srcRect.y);
  const m = sourceToWork(bitmap.width, bitmap.height, x);
  ctx.transform(m[0], m[1], m[2], m[3], m[4], m[5]);
  ctx.drawImage(bitmap, 0, 0);
}

export function encodeCanvas(canvas: HTMLCanvasElement, format: Format, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), FORMAT_MIME[format], format === "png" ? undefined : clamp(quality, 0.05, 1)));
}

/** Decodes an image blob honouring EXIF orientation; downscales anything larger than MAX_SIDE first. */
export async function loadBitmap(blob: Blob): Promise<{ bitmap: ImageBitmap; naturalW: number; naturalH: number; downscaled: boolean }> {
  if (typeof createImageBitmap !== "function") throw new Error("This browser cannot decode images for editing");
  const first = await createImageBitmap(blob, { imageOrientation: "from-image" });
  const naturalW = first.width;
  const naturalH = first.height;
  if (Math.max(naturalW, naturalH) <= MAX_SIDE) return { bitmap: first, naturalW, naturalH, downscaled: false };
  first.close();
  const s = MAX_SIDE / Math.max(naturalW, naturalH);
  const bitmap = await createImageBitmap(blob, {
    imageOrientation: "from-image",
    resizeWidth: Math.round(naturalW * s),
    resizeHeight: Math.round(naturalH * s),
    resizeQuality: "high",
  });
  return { bitmap, naturalW, naturalH, downscaled: true };
}

export function extForFile(name: string): string {
  const m = /\.([A-Za-z0-9]{1,5})$/.exec(name);
  return m ? m[1].toLowerCase() : "";
}
export const baseName = (name: string) => name.replace(/\.[A-Za-z0-9]{1,5}$/, "").replace(/[^A-Za-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "image";

/** Resizes / converts a file (used by the media upload step). GIFs are returned unchanged (animation would be lost). */
export async function resizeImageFile(file: File, opts: { maxSide: number; format: Format | "keep"; quality: number }): Promise<File> {
  if (file.type === "image/gif") return file;
  const { bitmap } = await loadBitmap(file);
  try {
    const target = opts.maxSide > 0 ? fitWithin(bitmap.width, bitmap.height, opts.maxSide, opts.maxSide) : { w: bitmap.width, h: bitmap.height };
    const format: Format = opts.format === "keep" ? (file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpeg") : opts.format;
    const canvas = document.createElement("canvas");
    drawWork(canvas, bitmap, IDENTITY, { x: 0, y: 0, w: bitmap.width, h: bitmap.height }, target.w, target.h, NO_ADJUST, format === "jpeg");
    const blob = await encodeCanvas(canvas, format, opts.quality);
    canvas.width = canvas.height = 0;
    if (!blob || blob.type !== FORMAT_MIME[format]) return file;
    const unchanged = target.w === bitmap.width && target.h === bitmap.height && FORMAT_MIME[format] === file.type;
    if (unchanged && blob.size >= file.size) return file;
    return new File([blob], `${baseName(file.name)}.${FORMAT_EXT[format]}`, { type: blob.type });
  } finally {
    bitmap.close();
  }
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 10240 ? 1 : 0)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}
