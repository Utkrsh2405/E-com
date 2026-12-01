import { ALLOWED_IMAGE_TYPES, MAX_UPLOAD_BYTES } from "../util";

export type UploadResult = { ok: true; url: string } | { ok: false; error: string };

export function precheckImage(file: File): string | null {
  if (!(ALLOWED_IMAGE_TYPES as readonly string[]).includes(file.type)) return `${file.name}: only JPG, PNG, WebP, AVIF and GIF images are supported`;
  if (file.size > MAX_UPLOAD_BYTES) return `${file.name}: larger than ${Math.round(MAX_UPLOAD_BYTES / 1024 / 1024)} MB`;
  return null;
}

/** Upload one image through the existing media API (POST /api/media) with progress. */
export function uploadImage(file: File, onProgress: (pct: number) => void, signal?: { xhr?: XMLHttpRequest }): Promise<UploadResult> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    if (signal) signal.xhr = xhr;
    const fd = new FormData();
    fd.append("file", file);
    fd.append("folder", "/");
    xhr.open("POST", "/api/media");
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onerror = () => resolve({ ok: false, error: "Network error" });
    xhr.onabort = () => resolve({ ok: false, error: "Cancelled" });
    xhr.onload = () => {
      let data: { created?: { url: string }[]; errors?: { error: string }[]; error?: string } = {};
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        /* non-JSON error body */
      }
      const c = data.created?.[0];
      if (xhr.status >= 200 && xhr.status < 300 && c?.url) resolve({ ok: true, url: c.url });
      else resolve({ ok: false, error: data.errors?.[0]?.error ?? data.error ?? `Upload failed (${xhr.status})` });
    };
    xhr.send(fd);
  });
}

/** "My photo-1.JPG" -> "My photo 1" (alt text suggestion, capped). */
export function altFromFilename(name: string): string {
  return name.replace(/\.[a-z0-9]+$/i, "").replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 120);
}
