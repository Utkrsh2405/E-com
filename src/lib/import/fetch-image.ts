import { createHash } from "node:crypto";
import { lookup as dnsLookup } from "node:dns/promises";
import https from "node:https";
import { isIP } from "node:net";
import { isBlockedIp, validateWebhookUrl } from "@/lib/events/ssrf";
import { db } from "@/lib/db";
import { getStorage, isStorageNotConfigured } from "@/lib/media";
import { ALLOWED_MIME, MAX_UPLOAD_BYTES, imageSize, normalizeFolder, sanitizeFilename, sniffMime } from "@/lib/media/validate";

export const FETCH_TIMEOUT_MS = 15_000;
export const MAX_REDIRECTS = 3;

export class ImageFetchError extends Error {}

/** Resolves a host and rejects when ANY address is private/reserved (DNS rebinding is closed by pinning). */
export async function resolvePublic(host: string): Promise<{ address: string; family: 4 | 6 }> {
  if (isIP(host)) {
    if (isBlockedIp(host)) throw new ImageFetchError("Blocked address");
    return { address: host, family: isIP(host) === 6 ? 6 : 4 };
  }
  const addrs = await Promise.race([
    dnsLookup(host, { all: true, verbatim: true }),
    new Promise<never>((_, rej) => setTimeout(() => rej(new ImageFetchError("DNS timeout")), FETCH_TIMEOUT_MS).unref()),
  ]);
  if (!addrs.length) throw new ImageFetchError("DNS returned no addresses");
  for (const a of addrs) if (isBlockedIp(a.address)) throw new ImageFetchError("Host resolves to a non-public address");
  return { address: addrs[0].address, family: addrs[0].family === 6 ? 6 : 4 };
}

/** One GET with pinned address; no redirect following (caller handles Location with re-validation). */
function getOnce(url: URL, host: string, pinned: { address: string; family: number }): Promise<{ status: number; location?: string; type: string; body: Buffer }> {
  return new Promise((resolve, reject) => {
    let done = false;
    const finish = (fn: () => void) => {
      if (!done) {
        done = true;
        clearTimeout(deadline);
        fn();
      }
    };
    const req = https.request(
      {
        protocol: "https:",
        hostname: host, // SNI + certificate verification against the real hostname
        port: url.port || undefined,
        path: `${url.pathname}${url.search}`,
        method: "GET",
        headers: { Accept: "image/avif,image/webp,image/png,image/jpeg,image/gif", "User-Agent": "StoreImporter/1.0", "Accept-Encoding": "identity" },
        lookup: (_h, opts, cb) => {
          const o = opts as { all?: boolean };
          if (o?.all) (cb as unknown as (e: null, a: { address: string; family: number }[]) => void)(null, [pinned]);
          else cb(null, pinned.address, pinned.family);
        },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400) {
          res.resume();
          return finish(() => resolve({ status, location: res.headers.location, type: "", body: Buffer.alloc(0) }));
        }
        const len = Number(res.headers["content-length"] ?? 0);
        if (len > MAX_UPLOAD_BYTES) {
          res.destroy();
          return finish(() => reject(new ImageFetchError("Image exceeds 10MB")));
        }
        const chunks: Buffer[] = [];
        let size = 0;
        res.on("data", (c: Buffer) => {
          size += c.length;
          if (size > MAX_UPLOAD_BYTES) {
            res.destroy();
            finish(() => reject(new ImageFetchError("Image exceeds 10MB")));
          } else chunks.push(c);
        });
        res.on("end", () => finish(() => resolve({ status, type: String(res.headers["content-type"] ?? ""), body: Buffer.concat(chunks) })));
        res.on("error", (e) => finish(() => reject(e)));
      },
    );
    // Hard wall-clock deadline (a slow-drip response never trips the socket timeout).
    const deadline = setTimeout(() => {
      req.destroy();
      finish(() => reject(new ImageFetchError("Timed out after 15s")));
    }, FETCH_TIMEOUT_MS);
    req.on("error", (e) => finish(() => reject(e)));
    req.end();
  });
}

/** Downloads a public https image. Throws ImageFetchError with a user-presentable message. */
export async function downloadImage(rawUrl: string): Promise<{ buffer: Buffer; mime: string }> {
  let current = rawUrl;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const check = validateWebhookUrl(current); // https only, public hostnames/IP literals, ports 443/8443
    if (!check.ok) throw new ImageFetchError(check.error);
    const pinned = await resolvePublic(check.host);
    let res;
    try {
      res = await getOnce(check.url, check.host, pinned);
    } catch (e) {
      throw e instanceof ImageFetchError ? e : new ImageFetchError("Download failed");
    }
    if (res.status >= 300 && res.status < 400) {
      if (!res.location) throw new ImageFetchError("Redirect without location");
      try {
        current = new URL(res.location, check.url).toString(); // re-validated at the top of the loop
      } catch {
        throw new ImageFetchError("Bad redirect");
      }
      continue;
    }
    if (res.status !== 200) throw new ImageFetchError(`HTTP ${res.status}`);
    const sniffed = sniffMime(res.body);
    if (!sniffed || !ALLOWED_MIME[sniffed]) throw new ImageFetchError("Not a jpeg/png/webp/avif/gif image");
    return { buffer: res.body, mime: sniffed };
  }
  throw new ImageFetchError("Too many redirects");
}

/**
 * Download + store + MediaAsset row. Keys derive from a hash of the source URL, so re-importing the same
 * file reuses the existing asset instead of duplicating it.
 */
export async function importImageFromUrl(rawUrl: string, alt: string | null, folder = "/imports"): Promise<{ id: string; url: string; reused: boolean }> {
  const f = normalizeFolder(folder);
  const prefix = f === "/" ? "" : f.slice(1) + "/";
  const hash = createHash("sha256").update(rawUrl).digest("hex").slice(0, 16);
  const existing = await db.mediaAsset.findFirst({ where: { key: { startsWith: `${prefix}${hash}-` } }, select: { id: true, url: true } });
  if (existing) return { ...existing, reused: true };

  const { buffer, mime } = await downloadImage(rawUrl);
  let name = "image";
  try {
    name = decodeURIComponent(new URL(rawUrl).pathname.split("/").pop() || "image");
  } catch {
    /* keep default */
  }
  const key = `${prefix}${hash}-${sanitizeFilename(name, ALLOWED_MIME[mime])}`;
  const storage = await getStorage();
  const { url } = await storage.put(key, buffer, mime);
  const dims = imageSize(buffer, mime);
  try {
    const asset = await db.mediaAsset.create({
      data: { key, url, mimeType: mime, sizeBytes: buffer.length, folder: f, altText: alt, width: dims?.width, height: dims?.height },
    });
    return { id: asset.id, url, reused: false };
  } catch (e) {
    const again = await db.mediaAsset.findUnique({ where: { key }, select: { id: true, url: true } });
    if (again) return { ...again, reused: true }; // concurrent import of the same URL
    await storage.delete(key).catch(() => {});
    throw e;
  }
}

/** Runs `fn` over items with bounded concurrency; never throws (errors are returned per item). */
export async function mapPool<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<({ ok: true; value: R } | { ok: false; error: string })[]> {
  const out: ({ ok: true; value: R } | { ok: false; error: string })[] = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      try {
        out[i] = { ok: true, value: await fn(items[i]) };
      } catch (e) {
        out[i] = { ok: false, error: e instanceof ImageFetchError || isStorageNotConfigured(e) ? e.message : "Download failed" };
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}
