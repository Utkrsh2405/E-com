import { createHash, createHmac, timingSafeEqual } from "node:crypto";

// Pure, dependency-free guards for the first-run setup wizard (unit-tested in guards.test.ts).

export const SETUP_COOKIE = "setup_unlock";
export const SETUP_COOKIE_TTL_SEC = 30 * 60;
export const SETUP_STEP = "unlock";

const sha = (s: string) => createHash("sha256").update(s, "utf8").digest();

/** Constant-time token comparison (digests hide the length too). Empty/unset expected never matches. */
export function tokensMatch(given: string, expected: string | undefined | null): boolean {
  const e = (expected ?? "").trim();
  if (!e) return false;
  return timingSafeEqual(sha(given.trim()), sha(e));
}

const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64url");
const mac = (secret: string, payload: string) => createHmac("sha256", secret).update(`setup:v1:${payload}`).digest("base64url");

/** Signed, short-lived, step-bound unlock cookie value: base64url(payload).hmac */
export function signUnlockCookie(secret: string, now = Date.now(), ttlSec = SETUP_COOKIE_TTL_SEC, step = SETUP_STEP): string {
  const payload = b64(JSON.stringify({ s: step, exp: now + ttlSec * 1000 }));
  return `${payload}.${mac(secret, payload)}`;
}

export function verifyUnlockCookie(secret: string | undefined, value: string | undefined | null, now = Date.now(), step = SETUP_STEP): boolean {
  if (!secret || !value || value.length > 512) return false;
  const [payload, sig, extra] = value.split(".");
  if (!payload || !sig || extra !== undefined) return false;
  const a = Buffer.from(sig);
  const b = Buffer.from(mac(secret, payload));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return false;
  try {
    const p = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { s?: unknown; exp?: unknown };
    return p.s === step && typeof p.exp === "number" && p.exp > now && p.exp - now <= SETUP_COOKIE_TTL_SEC * 1000 + 1000;
  } catch {
    return false;
  }
}

export type SetupInput = {
  adminExists: boolean;
  isProduction: boolean;
  tokenConfigured: boolean;
  authSecretSet: boolean;
  dbOk: boolean;
};
export type SetupDecision =
  | { status: "closed" } // an admin already exists: behave like the page does not exist
  | { status: "db_error" }
  | { status: "needs_auth_secret" }
  | { status: "needs_token" } // production without SETUP_TOKEN: refuse and explain how to set it
  | { status: "open"; requireToken: boolean; warnNoToken: boolean };

/** Single source of truth for "may the wizard run?". Order matters: DB first, then closed, then config. */
export function decideSetup(i: SetupInput): SetupDecision {
  if (!i.dbOk) return { status: "db_error" };
  if (i.adminExists) return { status: "closed" };
  if (!i.authSecretSet) return { status: "needs_auth_secret" };
  if (i.isProduction && !i.tokenConfigured) return { status: "needs_token" };
  return { status: "open", requireToken: i.tokenConfigured, warnNoToken: !i.tokenConfigured };
}

export { COUNTRIES } from "./countries";
