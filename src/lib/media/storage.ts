import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

export interface StorageDriver {
  /** Persist bytes under `key`; returns the public URL. */
  put(key: string, body: Buffer, contentType: string): Promise<{ url: string }>;
  delete(key: string): Promise<void>;
  url(key: string): string;
}

/** Dev default: writes under ./public/uploads, served at /uploads/<key>. */
export class LocalDiskDriver implements StorageDriver {
  private root = path.resolve(process.cwd(), "public", "uploads");

  private resolve(key: string) {
    const full = path.resolve(this.root, key);
    if (full !== this.root && !full.startsWith(this.root + path.sep)) throw new Error("Invalid storage key");
    return full;
  }
  url(key: string) {
    return `/uploads/${key.split("/").map(encodeURIComponent).join("/")}`;
  }
  async put(key: string, body: Buffer) {
    const full = this.resolve(key);
    await mkdir(path.dirname(full), { recursive: true });
    await writeFile(full, body);
    return { url: this.url(key) };
  }
  async delete(key: string) {
    try {
      await unlink(this.resolve(key));
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
    }
  }
}

/**
 * S3-compatible stub. Env: S3_ENDPOINT, S3_REGION, S3_BUCKET, S3_ACCESS_KEY_ID,
 * S3_SECRET_ACCESS_KEY, S3_PUBLIC_URL (CDN/base URL for reads).
 * TODO: install @aws-sdk/client-s3 and implement put/delete with PutObjectCommand /
 * DeleteObjectCommand (forcePathStyle for MinIO/R2). No network calls are made here.
 */
export class S3Driver implements StorageDriver {
  private cfg = {
    endpoint: process.env.S3_ENDPOINT,
    region: process.env.S3_REGION ?? "auto",
    bucket: process.env.S3_BUCKET,
    publicUrl: process.env.S3_PUBLIC_URL,
  };
  constructor() {
    if (!this.cfg.endpoint || !this.cfg.bucket) throw new Error("S3_ENDPOINT and S3_BUCKET are required for STORAGE_DRIVER=s3");
  }
  url(key: string) {
    const base = this.cfg.publicUrl ?? `${this.cfg.endpoint}/${this.cfg.bucket}`;
    return `${base.replace(/\/$/, "")}/${key.split("/").map(encodeURIComponent).join("/")}`;
  }
  async put(_key: string, _body: Buffer, _contentType: string): Promise<{ url: string }> {
    // TODO(@aws-sdk/client-s3): s3.send(new PutObjectCommand({ Bucket, Key: _key, Body: _body, ContentType: _contentType }))
    throw new Error("S3Driver.put not implemented: add @aws-sdk/client-s3");
  }
  async delete(_key: string): Promise<void> {
    // TODO(@aws-sdk/client-s3): s3.send(new DeleteObjectCommand({ Bucket, Key: _key }))
    throw new Error("S3Driver.delete not implemented: add @aws-sdk/client-s3");
  }
}

let driver: StorageDriver | undefined;
export function getStorage(): StorageDriver {
  driver ??= process.env.STORAGE_DRIVER === "s3" ? new S3Driver() : new LocalDiskDriver();
  return driver;
}
