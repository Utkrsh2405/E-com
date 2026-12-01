import { isIP } from "node:net";

// Pure URL / IP validation for outbound webhooks (SSRF protection). No I/O here; DNS checks live in webhooks.ts
// and reuse isBlockedIp() on every resolved address.

export type UrlCheck = { ok: true; url: URL; host: string } | { ok: false; error: string };

export type UrlCheckOptions = {
  /** Dev only: allow http and any port for localhost / loopback. Never true in production. */
  allowLocal?: boolean;
};

const ALLOWED_PORTS = new Set(["", "443", "8443"]);

function parseV4(ip: string): number[] | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  const nums = parts.map((p) => (/^\d{1,3}$/.test(p) ? Number(p) : NaN));
  return nums.some((n) => !(n >= 0 && n <= 255)) ? null : nums;
}

function v4Blocked([a, b, c]: number[], allowLoopback: boolean): boolean {
  if (a === 127) return !allowLoopback;
  if (a === 0 || a === 10) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a === 169 && b === 254) return true; // link-local + cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true;
  if (a === 192 && b === 168) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a === 198 && b === 51 && c === 100) return true;
  if (a === 203 && b === 0 && c === 113) return true;
  if (a >= 224) return true; // multicast, reserved, broadcast
  return false;
}

/** Expands an IPv6 literal (no brackets) to 8 16-bit groups, or null if invalid. */
function expandV6(ip: string): number[] | null {
  let s = ip.toLowerCase();
  const zone = s.indexOf("%");
  if (zone >= 0) s = s.slice(0, zone);
  // Embedded IPv4 tail (e.g. ::ffff:1.2.3.4)
  const lastColon = s.lastIndexOf(":");
  const tail = s.slice(lastColon + 1);
  if (tail.includes(".")) {
    const v4 = parseV4(tail);
    if (!v4) return null;
    s = `${s.slice(0, lastColon + 1)}${((v4[0] << 8) | v4[1]).toString(16)}:${((v4[2] << 8) | v4[3]).toString(16)}`;
  }
  const halves = s.split("::");
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(":") : [];
  const rest = halves.length === 2 ? (halves[1] ? halves[1].split(":") : []) : [];
  if (halves.length === 1 && head.length !== 8) return null;
  const fill = 8 - head.length - rest.length;
  if (halves.length === 2 && fill < 1) return null;
  const groups = [...head, ...(halves.length === 2 ? Array<string>(fill).fill("0") : []), ...rest];
  if (groups.length !== 8) return null;
  const out = groups.map((g) => (/^[0-9a-f]{1,4}$/.test(g) ? parseInt(g, 16) : NaN));
  return out.some(Number.isNaN) ? null : out;
}

/** True when the IP (v4 or v6 literal, brackets tolerated) must not be contacted. Unparseable input is blocked. */
export function isBlockedIp(input: string, opts: { allowLoopback?: boolean } = {}): boolean {
  const allowLoopback = !!opts.allowLoopback;
  let ip = input.trim();
  if (ip.startsWith("[") && ip.endsWith("]")) ip = ip.slice(1, -1);
  const kind = isIP(ip.split("%")[0]);
  if (kind === 4) {
    const v4 = parseV4(ip);
    return !v4 || v4Blocked(v4, allowLoopback);
  }
  if (kind === 6) {
    const g = expandV6(ip);
    if (!g) return true;
    const zeroTo = (n: number) => g.slice(0, n).every((x) => x === 0);
    if (zeroTo(7) && g[7] === 1) return !allowLoopback; // ::1
    if (zeroTo(8)) return true; // ::
    if (zeroTo(5) && g[5] === 0xffff) {
      return v4Blocked([g[6] >> 8, g[6] & 255, g[7] >> 8, g[7] & 255], allowLoopback); // ::ffff:a.b.c.d
    }
    if (zeroTo(6)) return true; // deprecated IPv4-compatible ::a.b.c.d
    if (g[0] === 0x64 && g[1] === 0xff9b) return true; // NAT64 (can reach internal v4)
    if ((g[0] & 0xfe00) === 0xfc00) return true; // fc00::/7 unique local
    if ((g[0] & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
    if ((g[0] & 0xffc0) === 0xfec0) return true; // fec0::/10 site-local (deprecated)
    if ((g[0] & 0xff00) === 0xff00) return true; // multicast
    if (g[0] === 0x2001 && g[1] === 0x0db8) return true; // documentation
    if (g[0] === 0x2002) return true; // 6to4 (embeds arbitrary v4)
    if (g[0] === 0x2001 && g[1] === 0) return true; // Teredo
    return false;
  }
  return true;
}

function isLocalHostname(h: string): boolean {
  return h === "localhost" || h.endsWith(".localhost");
}

/**
 * Syntactic check of a webhook URL. Used at save time and again at delivery time (before DNS).
 * `host` is returned without IPv6 brackets.
 */
export function validateWebhookUrl(raw: string, opts: UrlCheckOptions = {}): UrlCheck {
  const allowLocal = !!opts.allowLocal;
  if (typeof raw !== "string" || raw.length === 0 || raw.length > 2048) return { ok: false, error: "URL is missing or too long" };
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return { ok: false, error: "Not a valid URL" };
  }
  if (url.username || url.password) return { ok: false, error: "Credentials in URL are not allowed" };
  if (url.protocol !== "https:" && url.protocol !== "http:") return { ok: false, error: "Only https URLs are allowed" };

  let host = url.hostname.toLowerCase();
  if (host.startsWith("[") && host.endsWith("]")) host = host.slice(1, -1);
  host = host.replace(/\.$/, "");
  if (!host) return { ok: false, error: "URL has no host" };

  const literal = isIP(host) !== 0;
  const isLoopbackLiteral = literal && isBlockedIp(host) && !isBlockedIp(host, { allowLoopback: true });
  const localOk = allowLocal && (isLocalHostname(host) || isLoopbackLiteral);

  if (url.protocol === "http:" && !localOk) {
    return { ok: false, error: allowLocal ? "http is only allowed for localhost" : "Only https URLs are allowed" };
  }
  if (!localOk && !ALLOWED_PORTS.has(url.port)) return { ok: false, error: "Only ports 443 and 8443 are allowed" };

  if (literal) {
    if (isBlockedIp(host, { allowLoopback: allowLocal })) {
      return { ok: false, error: "Private or reserved IP addresses are not allowed" };
    }
  } else if (isLocalHostname(host)) {
    if (!allowLocal) return { ok: false, error: "localhost is not allowed" };
  } else {
    if (!host.includes(".")) return { ok: false, error: "Host must be a fully qualified domain name" };
    if (/\.(local|internal|localdomain|lan|home|corp|intranet)$/.test(host)) {
      return { ok: false, error: "Internal hostnames are not allowed" };
    }
  }
  return { ok: true, url, host };
}
