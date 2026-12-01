import { createHash } from "node:crypto";
import { rateLimit } from "@/lib/analytics/store";

const h = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 32);

/**
 * Client IP from a TRUSTED source only. Never the leftmost X-Forwarded-For entry (attacker-controlled).
 * - TRUSTED_IP_HEADER (e.g. "x-vercel-forwarded-for", "cf-connecting-ip") if the edge sets/overwrites it, else
 * - the Nth-from-right X-Forwarded-For entry, N = TRUSTED_PROXY_COUNT (default 1: the hop your nearest proxy appended).
 */
export function clientIp(headers: Pick<Headers, "get">): string {
  const trusted = process.env.TRUSTED_IP_HEADER?.trim().toLowerCase();
  if (trusted) {
    const v = headers.get(trusted)?.split(",")[0]?.trim();
    if (v) return v.slice(0, 64);
  }
  const n = Math.max(1, Math.min(10, Number(process.env.TRUSTED_PROXY_COUNT) || 1));
  const parts = (headers.get("x-forwarded-for") ?? "").split(",").map((x) => x.trim()).filter(Boolean);
  const ip = parts[parts.length - n];
  return ip ? ip.slice(0, 64) : "unknown";
}

/** Fixed-window limit keyed by a namespaced, hashed identity. Returns true if allowed. */
export function limitBy(scope: string, id: string, limit: number, windowSec: number): Promise<boolean> {
  return rateLimit(`${scope}:${h(id)}`, limit, windowSec);
}
