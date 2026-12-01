export type UploadResult = { id: string; url: string };

/**
 * Uploads one file through the existing POST /api/media endpoint (multipart: file, folder, altText).
 * Resolves with the created asset or rejects with a readable message. `abort()` cancels the request.
 */
export function uploadMedia(file: File, opts: { folder?: string; altText?: string; onProgress?: (percent: number) => void } = {}): { promise: Promise<UploadResult>; abort: () => void } {
  const xhr = new XMLHttpRequest();
  const promise = new Promise<UploadResult>((resolve, reject) => {
    const fd = new FormData();
    fd.append("file", file);
    fd.append("folder", opts.folder || "/");
    if (opts.altText?.trim()) fd.append("altText", opts.altText.trim().slice(0, 500));
    xhr.open("POST", "/api/media");
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) opts.onProgress?.(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onerror = () => reject(new Error("Network error"));
    xhr.onabort = () => reject(new Error("Cancelled"));
    xhr.onload = () => {
      let data: { created?: { id: string; url: string }[]; errors?: { error: string }[]; error?: string } = {};
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        /* non-JSON error body */
      }
      const c = data.created?.[0];
      if (xhr.status >= 200 && xhr.status < 300 && c) resolve({ id: c.id, url: c.url });
      else reject(new Error(data.errors?.[0]?.error ?? data.error ?? `Upload failed (${xhr.status})`));
    };
    xhr.send(fd);
  });
  return { promise, abort: () => xhr.abort() };
}
