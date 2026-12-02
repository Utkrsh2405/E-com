import { encodeKey, StorageError, type StorageDriver } from "./types";
import { amzDateNow, awsUriEncode, sha256Hex, signV4 } from "./sigv4";

export type S3Config = {
  endpoint?: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  publicUrl?: string;
  forcePathStyle: boolean;
  /** Optional key prefix such as "store/" (ends with "/"). Applied inside the driver. */
  pathPrefix?: string;
  /** Optional pre-request check (throws to block), e.g. DNS-resolves the host and rejects private addresses. */
  guardHost?: (url: string) => Promise<void>;
};

export const S3_TIMEOUT_MS = 30_000;

type Env = Record<string, string | undefined>;

export function s3ConfigFromEnv(env: Env = process.env): S3Config | null {
  const bucket = env.S3_BUCKET?.trim();
  const accessKeyId = env.S3_ACCESS_KEY_ID?.trim();
  const secretAccessKey = env.S3_SECRET_ACCESS_KEY?.trim();
  if (!bucket || !accessKeyId || !secretAccessKey) return null;
  const endpoint = env.S3_ENDPOINT?.trim().replace(/\/+$/, "") || undefined;
  const pathEnv = env.S3_FORCE_PATH_STYLE?.trim().toLowerCase();
  return {
    endpoint,
    region: env.S3_REGION?.trim() || (endpoint ? "auto" : "us-east-1"),
    bucket,
    accessKeyId,
    secretAccessKey,
    pathPrefix: env.S3_PATH_PREFIX?.trim().replace(/^\/+/, "").replace(/\/*$/, "/").replace(/^\/$/, "") || undefined,
    publicUrl: env.S3_PUBLIC_URL?.trim().replace(/\/+$/, "") || undefined,
    // custom endpoints (R2, MinIO, Supabase, Spaces) default to path-style; AWS default is virtual-hosted
    forcePathStyle: pathEnv ? pathEnv === "true" || pathEnv === "1" : !!endpoint,
  };
}

/** Where to PUT/DELETE an object. `path` is unencoded; `url` is fully encoded. */
export function s3ObjectTarget(cfg: S3Config, key: string): { host: string; path: string; url: string } {
  const base = new URL(cfg.endpoint ?? `https://s3.${cfg.region}.amazonaws.com`);
  const host = cfg.forcePathStyle ? base.host : `${cfg.bucket}.${base.host}`;
  const basePath = base.pathname.replace(/\/+$/, "");
  const path = `${basePath}${cfg.forcePathStyle ? `/${cfg.bucket}` : ""}/${key}`;
  return { host, path, url: `${base.protocol}//${host}${path.split("/").map(awsUriEncode).join("/")}` };
}

export class S3CompatibleDriver implements StorageDriver {
  constructor(private cfg: S3Config) {}

  private full(key: string) {
    return `${this.cfg.pathPrefix ?? ""}${key}`;
  }

  url(key: string) {
    const k = this.full(key);
    if (this.cfg.publicUrl) return `${this.cfg.publicUrl}/${encodeKey(k)}`;
    return s3ObjectTarget(this.cfg, k).url;
  }

  private async send(method: "PUT" | "DELETE", key: string, body?: Buffer, contentType?: string) {
    const t = s3ObjectTarget(this.cfg, this.full(key));
    const amzDate = amzDateNow();
    const payloadHash = sha256Hex(body ?? "");
    const signed: Record<string, string> = { host: t.host, "x-amz-date": amzDate, "x-amz-content-sha256": payloadHash };
    if (contentType) signed["content-type"] = contentType;
    const { authorization } = signV4({
      method,
      path: t.path,
      headers: signed,
      payloadHash,
      accessKeyId: this.cfg.accessKeyId,
      secretAccessKey: this.cfg.secretAccessKey,
      region: this.cfg.region,
      service: "s3",
      amzDate,
    });
    const sendHeaders: Record<string, string> = { ...signed, authorization };
    delete sendHeaders.host; // fetch sets Host itself
    try {
      await this.cfg.guardHost?.(t.url);
    } catch {
      throw new StorageError(`S3 ${method} blocked: endpoint host is not allowed`);
    }
    let res: Response;
    try {
      res = await fetch(t.url, {
        method,
        headers: sendHeaders,
        body: body ? new Uint8Array(body) : undefined,
        redirect: "manual",
        signal: AbortSignal.timeout(S3_TIMEOUT_MS),
      });
    } catch {
      throw new StorageError(`S3 ${method} failed (network or timeout)`);
    }
    if (res.status >= 300 && res.status < 400) throw new StorageError(`S3 ${method} was redirected (HTTP ${res.status})`, res.status);
    return res;
  }

  async put(key: string, body: Buffer, contentType: string) {
    const res = await this.send("PUT", key, body, contentType);
    if (!res.ok) throw new StorageError(`S3 upload failed (HTTP ${res.status})`, res.status);
    return { url: this.url(key) };
  }

  async delete(key: string) {
    const res = await this.send("DELETE", key);
    if (!res.ok && res.status !== 404) throw new StorageError(`S3 delete failed (HTTP ${res.status})`, res.status);
  }
}
