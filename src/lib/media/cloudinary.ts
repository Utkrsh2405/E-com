import crypto from "node:crypto";
import { StorageError, type StorageDriver } from "./types";

export type CloudinaryConfig = {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
  /** Optional folder/prefix applied to the public_id (no leading/trailing slash). */
  folder?: string;
};

export const CLOUDINARY_API_HOST = "api.cloudinary.com";
export const CLOUDINARY_DELIVERY_HOST = "res.cloudinary.com";
export const CLOUDINARY_TIMEOUT_MS = 30_000;

type Env = Record<string, string | undefined>;

/**
 * Cloud name is used as a URL path segment, never as a host, so it only needs validating against Cloudinary's
 * allowed charset (letters, digits, underscore, dash) to rule out path/query injection - not SSRF checks, which
 * apply to user-supplied hosts; the API and delivery hosts here are fixed literals, not user input.
 */
export function isValidCloudName(name: string): boolean {
  return /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(name);
}

export function cloudinaryConfigFromEnv(env: Env = process.env): CloudinaryConfig | null {
  const cloudName = env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = env.CLOUDINARY_API_SECRET?.trim();
  if (!cloudName || !apiKey || !apiSecret || !isValidCloudName(cloudName)) return null;
  const folder = env.CLOUDINARY_FOLDER?.trim().replace(/^\/+/, "").replace(/\/+$/, "") || undefined;
  return { cloudName, apiKey, apiSecret, folder };
}

/** Cloudinary's documented signing algorithm: sort params, join as key=value&..., append the secret, sha1 hex. */
export function cloudinarySignature(params: Record<string, string | number | undefined>, apiSecret: string): string {
  const toSign = Object.keys(params)
    .filter((k) => params[k] !== undefined && params[k] !== null && params[k] !== "")
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join("&");
  return crypto.createHash("sha1").update(toSign + apiSecret, "utf8").digest("hex");
}

/** public_id = folder/key without its file extension; Cloudinary stores the format (extension) separately. */
export function cloudinaryPublicId(cfg: Pick<CloudinaryConfig, "folder">, key: string): string {
  const noExt = key.replace(/\.[^./]+$/, "");
  return cfg.folder ? `${cfg.folder}/${noExt}` : noExt;
}

function extOf(key: string): string {
  const m = /\.([^./]+)$/.exec(key);
  return m ? m[1]!.toLowerCase() : "jpg";
}

/** Builds the predictable public delivery URL: res.cloudinary.com/<cloud_name>/image/upload/<public_id>.<ext> */
export function cloudinaryDeliveryUrl(cfg: Pick<CloudinaryConfig, "cloudName" | "folder">, key: string): string {
  const publicId = cloudinaryPublicId(cfg, key);
  const ext = extOf(key);
  const encodedId = publicId.split("/").map(encodeURIComponent).join("/");
  return `https://${CLOUDINARY_DELIVERY_HOST}/${encodeURIComponent(cfg.cloudName)}/image/upload/${encodedId}.${ext}`;
}

function explainError(status: number, body: { error?: { message?: string } } | null): string {
  const msg = body?.error?.message;
  if (status === 401) return "Cloudinary rejected the API key/secret (invalid signature or credentials).";
  if (status === 420 || status === 429) return "Cloudinary rate limited this request. Try again shortly.";
  if (status === 404) return "Cloudinary could not find the cloud name. Check it.";
  if (msg) return `Cloudinary error: ${msg}`;
  return `Cloudinary request failed (HTTP ${status}).`;
}

export class CloudinaryDriver implements StorageDriver {
  constructor(private cfg: CloudinaryConfig) {}

  url(key: string): string {
    return cloudinaryDeliveryUrl(this.cfg, key);
  }

  async put(key: string, body: Buffer, contentType: string): Promise<{ url: string }> {
    const publicId = cloudinaryPublicId(this.cfg, key);
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = cloudinarySignature({ public_id: publicId, timestamp }, this.cfg.apiSecret);
    const form = new FormData();
    form.append("file", new Blob([new Uint8Array(body)], { type: contentType }), "upload");
    form.append("public_id", publicId);
    form.append("timestamp", String(timestamp));
    form.append("api_key", this.cfg.apiKey);
    form.append("signature", signature);
    const endpoint = `https://${CLOUDINARY_API_HOST}/v1_1/${encodeURIComponent(this.cfg.cloudName)}/image/upload`;
    let res: Response;
    try {
      res = await fetch(endpoint, { method: "POST", body: form, signal: AbortSignal.timeout(CLOUDINARY_TIMEOUT_MS) });
    } catch {
      throw new StorageError("Cloudinary upload failed (network or timeout)");
    }
    const data = (await res.json().catch(() => null)) as { secure_url?: string; error?: { message?: string } } | null;
    if (!res.ok) throw new StorageError(explainError(res.status, data), res.status);
    const url = typeof data?.secure_url === "string" ? data.secure_url : this.url(key);
    return { url };
  }

  async delete(key: string): Promise<void> {
    const publicId = cloudinaryPublicId(this.cfg, key);
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = cloudinarySignature({ public_id: publicId, timestamp }, this.cfg.apiSecret);
    const endpoint = `https://${CLOUDINARY_API_HOST}/v1_1/${encodeURIComponent(this.cfg.cloudName)}/image/destroy`;
    const body = new URLSearchParams({ public_id: publicId, timestamp: String(timestamp), api_key: this.cfg.apiKey, signature });
    let res: Response;
    try {
      res = await fetch(endpoint, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body,
        signal: AbortSignal.timeout(CLOUDINARY_TIMEOUT_MS),
      });
    } catch {
      throw new StorageError("Cloudinary delete failed (network or timeout)");
    }
    const data = (await res.json().catch(() => null)) as { result?: string; error?: { message?: string } } | null;
    if (!res.ok) throw new StorageError(explainError(res.status, data), res.status);
    if (data?.result && data.result !== "ok" && data.result !== "not found") {
      throw new StorageError(`Cloudinary delete failed: ${data.result}`);
    }
  }
}
