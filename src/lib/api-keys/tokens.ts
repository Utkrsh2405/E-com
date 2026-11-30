import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

// Pure helpers (no DB). The full key is shown ONCE at creation; only its sha256 hash + a short prefix are stored.

export const API_SCOPES = ["products:read", "products:write", "orders:read", "customers:read", "inventory:write"] as const;
export type ApiScope = (typeof API_SCOPES)[number];

export const SCOPE_LABELS: Record<ApiScope, string> = {
  "products:read": "Read products and variants",
  "products:write": "Write products (reserved for future endpoints)",
  "orders:read": "Read orders (no customer PII unless customers:read is also granted)",
  "customers:read": "Read customers (email, name, phone, tags)",
  "inventory:write": "Adjust variant stock",
};

export const KEY_PREFIX = "sk_live_";
const PREFIX_LEN = 8; // 8 chars of the random part (the literal 'sk_live_' is identical for every key)

export const isApiScope = (v: unknown): v is ApiScope => typeof v === "string" && (API_SCOPES as readonly string[]).includes(v);

export function hashKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

/** sk_live_ + 32 random bytes (base64url, 43 chars). */
export function generateApiKey(): { key: string; prefix: string; hash: string } {
  const secret = randomBytes(32).toString("base64url");
  const key = KEY_PREFIX + secret;
  return { key, prefix: secret.slice(0, PREFIX_LEN), hash: hashKey(key) };
}

/** Extracts and shape-checks a bearer key. Returns null for anything malformed (never throws). */
export function parseBearer(header: string | null | undefined): { key: string; prefix: string } | null {
  if (!header) return null;
  const m = /^Bearer\s+(\S+)$/i.exec(header.trim());
  if (!m) return null;
  const key = m[1];
  if (!/^sk_live_[A-Za-z0-9_-]{43}$/.test(key)) return null;
  return { key, prefix: key.slice(KEY_PREFIX.length, KEY_PREFIX.length + PREFIX_LEN) };
}

/** Constant-time comparison of two hex sha256 digests. */
export function verifyKeyHash(key: string, storedHash: string): boolean {
  const a = Buffer.from(hashKey(key), "hex");
  let b: Buffer;
  try {
    b = Buffer.from(storedHash, "hex");
  } catch {
    return false;
  }
  return a.length === b.length && timingSafeEqual(a, b);
}

export function hasScope(granted: readonly string[], required: ApiScope): boolean {
  return granted.includes(required);
}

/** Display form safe to show in lists. */
export const displayPrefix = (prefix: string) => `${KEY_PREFIX}${prefix}...`;

// Opaque cursor pagination (cursor = id of last row).
export const MAX_PAGE = 100;
export const ID_RE = /^[a-z0-9]{8,40}$/i;
export const encodeCursor = (id: string) => Buffer.from(id).toString("base64url");
export function decodeCursor(raw: string | null | undefined): string | null | "invalid" {
  if (!raw) return null;
  if (raw.length > 80) return "invalid";
  const id = Buffer.from(raw, "base64url").toString("utf8");
  return ID_RE.test(id) ? id : "invalid";
}
export function parseLimit(raw: string | null | undefined): number {
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 ? Math.min(n, MAX_PAGE) : 50;
}
