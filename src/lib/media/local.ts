import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { encodeKey, type StorageDriver } from "./types";

/** Dev only: writes under ./public/uploads, served at /uploads/<key>. Never used in production / on Vercel. */
export class LocalDiskDriver implements StorageDriver {
  private root = path.resolve(process.cwd(), "public", "uploads");

  private resolve(key: string) {
    const full = path.resolve(this.root, key);
    if (full !== this.root && !full.startsWith(this.root + path.sep)) throw new Error("Invalid storage key");
    return full;
  }
  url(key: string) {
    return `/uploads/${encodeKey(key)}`;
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
