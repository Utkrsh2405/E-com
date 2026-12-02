import { encodeKey, StorageError, type StorageDriver } from "./types";

/**
 * Vercel Blob via plain fetch (no SDK). Contract (as used by @vercel/blob):
 *   PUT  {BLOB_API_URL}/{pathname}   Authorization: Bearer <token>, x-api-version, x-content-type,
 *        x-add-random-suffix: 0, x-allow-overwrite: 1  -> JSON { url, pathname, ... }
 *   POST {BLOB_API_URL}/delete       JSON { urls: [...] }
 * Public URLs look like https://<storeId>.public.blob.vercel-storage.com/<pathname>; storeId is parsed
 * from the token (vercel_blob_rw_<storeId>_<secret>). Constants below are the single place to adjust.
 */
export const BLOB_API_URL = "https://blob.vercel-storage.com";
export const BLOB_API_VERSION = "7";
export const BLOB_TIMEOUT_MS = 30_000;

export function blobStoreId(token: string | undefined): string | null {
  const m = /^vercel_blob_rw_([A-Za-z0-9]+)_/.exec(token ?? "");
  return m ? m[1]!.toLowerCase() : null;
}

export function blobPublicBase(token: string | undefined): string | null {
  const id = blobStoreId(token);
  return id ? `https://${id}.public.blob.vercel-storage.com` : null;
}

export class VercelBlobDriver implements StorageDriver {
  private urls = new Map<string, string>();
  constructor(private token: string = process.env.BLOB_READ_WRITE_TOKEN ?? "") {}

  private headers(extra: Record<string, string> = {}) {
    return { authorization: `Bearer ${this.token}`, "x-api-version": BLOB_API_VERSION, ...extra };
  }

  url(key: string) {
    const known = this.urls.get(key);
    if (known) return known;
    const base = blobPublicBase(this.token);
    if (!base) throw new StorageError("Cannot derive Blob public URL from token");
    return `${base}/${encodeKey(key)}`;
  }

  async put(key: string, body: Buffer, contentType: string) {
    let res: Response;
    try {
      res = await fetch(`${BLOB_API_URL}/${encodeKey(key)}`, {
        method: "PUT",
        headers: this.headers({ "x-content-type": contentType, "x-add-random-suffix": "0", "x-allow-overwrite": "1", "x-cache-control-max-age": "31536000" }),
        body: new Uint8Array(body),
        signal: AbortSignal.timeout(BLOB_TIMEOUT_MS),
      });
    } catch {
      throw new StorageError("Blob upload failed (network or timeout)");
    }
    if (!res.ok) throw new StorageError(`Blob upload failed (HTTP ${res.status})`, res.status);
    const data = (await res.json().catch(() => null)) as { url?: unknown } | null;
    const url = typeof data?.url === "string" && data.url.startsWith("https://") ? data.url : this.url(key);
    this.urls.set(key, url);
    return { url };
  }

  async delete(key: string) {
    let res: Response;
    try {
      res = await fetch(`${BLOB_API_URL}/delete`, {
        method: "POST",
        headers: this.headers({ "content-type": "application/json" }),
        body: JSON.stringify({ urls: [this.url(key)] }),
        signal: AbortSignal.timeout(BLOB_TIMEOUT_MS),
      });
    } catch {
      throw new StorageError("Blob delete failed (network or timeout)");
    }
    if (!res.ok && res.status !== 404) throw new StorageError(`Blob delete failed (HTTP ${res.status})`);
  }
}
