import { createHmac, timingSafeEqual } from "node:crypto";

export function hmacSha256(secret: string, data: string, enc: "hex" | "base64"): string {
  return createHmac("sha256", secret).update(data, "utf8").digest(enc);
}

/** Constant-time string comparison (length mismatch returns false without throwing). */
export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

export function requireCred(credentials: Record<string, string>, key: string): string {
  const v = credentials[key];
  if (!v) throw new Error(`Payment provider credential "${key}" is not configured`);
  return v;
}

/** fetch + JSON with timeout. Error messages never include request headers/credentials. */
export async function providerJson<T = Record<string, unknown>>(
  provider: string,
  url: string,
  init: RequestInit,
): Promise<T> {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(15_000), cache: "no-store" });
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  if (!res.ok) {
    throw new Error(`${provider} API error (HTTP ${res.status})`);
  }
  return body as T;
}
