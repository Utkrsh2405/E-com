import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { isBlockedIp } from "@/lib/events/ssrf";

export type EndpointCheck = { ok: true; value: string } | { ok: false; error: string };

const isLocalHost = (h: string) => h === "localhost" || h.endsWith(".localhost");

/**
 * Validates a user-entered S3 endpoint / public URL (SSRF guard). https only; http is allowed solely for
 * localhost/127.0.0.1 outside production. No credentials, no private/link-local IPs in production.
 * Returns the URL without trailing slashes (and without query/hash).
 */
export function validateStorageUrl(raw: string, opts: { production: boolean }): EndpointCheck {
  const input = raw.trim();
  if (!input) return { ok: false, error: "URL is empty" };
  if (input.length > 2048) return { ok: false, error: "URL is too long" };
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    return { ok: false, error: "Enter a full URL such as https://example.com" };
  }
  if (url.username || url.password) return { ok: false, error: "Do not put credentials in the URL" };
  if (url.protocol !== "https:" && url.protocol !== "http:") return { ok: false, error: "Only https URLs are allowed" };
  let host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (host.startsWith("[") && host.endsWith("]")) host = host.slice(1, -1);
  if (!host) return { ok: false, error: "URL has no host" };
  const literal = isIP(host) !== 0;
  const loopback = isLocalHost(host) || (literal && isBlockedIp(host) && !isBlockedIp(host, { allowLoopback: true }));
  if (url.protocol === "http:" && (opts.production || !loopback)) {
    return { ok: false, error: opts.production ? "Only https URLs are allowed" : "http is only allowed for localhost" };
  }
  if (opts.production) {
    if (url.port && url.port !== "443" && url.port !== "8443") return { ok: false, error: "Only ports 443 and 8443 are allowed" };
    if (literal && isBlockedIp(host)) return { ok: false, error: "Private or reserved IP addresses are not allowed" };
    if (isLocalHost(host) || (!literal && !host.includes("."))) return { ok: false, error: "Internal hostnames are not allowed" };
    if (/\.(local|internal|localdomain|lan|home|corp|intranet)$/.test(host)) return { ok: false, error: "Internal hostnames are not allowed" };
  } else if (literal && isBlockedIp(host, { allowLoopback: true }) && !loopback) {
    return { ok: false, error: "Private or reserved IP addresses are not allowed" };
  }
  const path = url.pathname.replace(/\/+$/, "");
  return { ok: true, value: `${url.protocol}//${url.host}${path}` };
}

/** Optional key prefix: "a/b" form, safe characters only, no traversal. Returns "" when empty. */
export function normalizePathPrefix(raw: string): { ok: true; value: string } | { ok: false; error: string } {
  const parts = raw.split("/").map((s) => s.trim()).filter(Boolean);
  if (!parts.length) return { ok: true, value: "" };
  if (parts.length > 5 || parts.some((p) => p === "." || p === ".." || !/^[A-Za-z0-9._-]{1,64}$/.test(p))) {
    return { ok: false, error: "Use letters, numbers, dot, dash or underscore (max 5 folders)" };
  }
  return { ok: true, value: parts.join("/") + "/" };
}

/**
 * Resolves the host and rejects when any address is private/reserved (blocks names like a.b.c.nip.io that point
 * inward). Call at test time and before driver requests so DNS rebinding after save is also caught.
 * Outside production, loopback is allowed so local MinIO works.
 */
export async function assertPublicHost(urlOrHost: string, opts: { production: boolean }): Promise<void> {
  let host = urlOrHost;
  try {
    host = new URL(urlOrHost).hostname;
  } catch {}
  host = host.toLowerCase().replace(/\.$/, "");
  if (host.startsWith("[") && host.endsWith("]")) host = host.slice(1, -1);
  const allowLoopback = !opts.production;
  if (isIP(host) !== 0) {
    if (isBlockedIp(host, { allowLoopback })) throw new Error("Private or reserved IP addresses are not allowed");
    return;
  }
  if (allowLoopback && (host === "localhost" || host.endsWith(".localhost"))) return;
  let addrs: { address: string }[];
  try {
    addrs = await lookup(host, { all: true });
  } catch {
    throw new Error("The host name could not be resolved");
  }
  if (!addrs.length || addrs.some((a) => isBlockedIp(a.address, { allowLoopback }))) {
    throw new Error("The host resolves to a private or reserved address");
  }
}
