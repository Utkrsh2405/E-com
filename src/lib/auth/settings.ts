import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/lib/db";
import { decryptJson } from "@/lib/crypto";
import { normalizeAuthSettings } from "./settings-validate";
import {
  DEFAULT_AUTH_SETTINGS,
  type PublicAuthSettings,
  type ResolvedAuthSettings,
} from "./settings-types";

// Server only. Storage convention: see settings-types.ts.
//
// Caching decision: decrypted OAuth secrets must never be written to Next's 'use cache' store (it serializes
// return values into a shared cache that may be persisted/remote). So:
//  - getAuthSettings() (has secrets) keeps a SHORT in-process memory cache (30s) and is invalidated by
//    clearAuthSettingsCache() when settings are saved (same process) - other instances converge within the TTL.
//  - getPublicAuthSettings() (no secrets) uses 'use cache' + cacheTag('auth-settings') and is invalidated by
//    revalidateTag('auth-settings', 'max').

const TTL_MS = 30_000;
let memo: { at: number; value: ResolvedAuthSettings } | null = null;

export function clearAuthSettingsCache(): void {
  memo = null;
}

type Row = { provider: string; isActive: boolean; encryptedCredentials: string | null; settingsJson: unknown };

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

function creds(row: Row | undefined): Record<string, string> {
  if (!row?.encryptedCredentials) return {};
  try {
    return decryptJson<Record<string, string>>(row.encryptedCredentials);
  } catch {
    return {}; // key rotated/corrupt: treat as not configured
  }
}

function social(
  row: Row | undefined,
  idKey: string,
  secretKey: string,
  envId: string | undefined,
  envSecret: string | undefined,
): { id: string; secret: string } | null {
  if (row?.isActive) {
    const id = obj(row.settingsJson)[idKey];
    const secret = creds(row)[secretKey];
    if (typeof id === "string" && id && secret) return { id, secret };
  }
  // Vault has no usable credentials: fall back to environment variables.
  if (!row?.encryptedCredentials && envId && envSecret) return { id: envId, secret: envSecret };
  return null;
}

async function loadRows(): Promise<Row[]> {
  return db.integrationConfig.findMany({
    where: { category: "AUTH" },
    select: { provider: true, isActive: true, encryptedCredentials: true, settingsJson: true },
  });
}

function resolveFrom(rows: Row[]): ResolvedAuthSettings {
  const by = (p: string) => rows.find((r) => r.provider === p);
  const g = social(by("google"), "clientId", "client_secret", process.env.AUTH_GOOGLE_ID, process.env.AUTH_GOOGLE_SECRET);
  const f = social(by("facebook"), "appId", "app_secret", process.env.AUTH_FACEBOOK_ID, process.env.AUTH_FACEBOOK_SECRET);
  return {
    ...normalizeAuthSettings(by("auth-settings")?.settingsJson),
    google: g ? { clientId: g.id, clientSecret: g.secret } : null,
    facebook: f ? { appId: f.id, appSecret: f.secret } : null,
  };
}

/** Server only. Includes decrypted secrets - never pass the result to a Client Component. */
export async function getAuthSettings(): Promise<ResolvedAuthSettings> {
  const now = Date.now();
  if (memo && now - memo.at < TTL_MS) return memo.value;
  let value: ResolvedAuthSettings;
  try {
    value = resolveFrom(await loadRows());
  } catch {
    value = { ...DEFAULT_AUTH_SETTINGS, google: null, facebook: null };
  }
  memo = { at: now, value };
  return value;
}

async function loadPublic(): Promise<PublicAuthSettings> {
  "use cache";
  cacheTag("auth-settings");
  cacheLife("minutes");
  // Secrets are decrypted only to decide "is it usable"; only booleans are returned (and cached).
  let resolved: ResolvedAuthSettings;
  try {
    resolved = resolveFrom(await loadRows());
  } catch {
    resolved = { ...DEFAULT_AUTH_SETTINGS, google: null, facebook: null };
  }
  const { google, facebook, ...methods } = resolved;
  return { ...methods, googleEnabled: !!google, metaEnabled: !!facebook };
}

/** Safe for the browser: no secrets. Social buttons only count as enabled when credentials exist. */
export async function getPublicAuthSettings(): Promise<PublicAuthSettings> {
  return loadPublic();
}
