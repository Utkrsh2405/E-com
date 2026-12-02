import { decryptJson, encryptJson } from "@/lib/crypto";
import { getSetting, setSetting } from "@/lib/settings/store";
import { mergeStorageEnv, type Env, type SavedStorage } from "./merge";

/**
 * Admin-entered storage settings live in StoreSetting key "storage:config" (the IntegrationCategory enum has no
 * storage value and the schema must not change). Non-secret fields are plain JSON; access key id, secret access
 * key and the Blob token are encrypted together in `enc` with the same AES-GCM vault as integrations.
 */
export const STORAGE_SETTING_KEY = "storage:config";

type Stored = { public: Omit<SavedStorage, "accessKeyId" | "secretAccessKey" | "blobToken">; enc?: string };

function parse(v: unknown): Stored | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Stored;
  return o.public && typeof o.public === "object" ? o : null;
}

/** Server-only. Decrypted saved settings (or null). Never send the result to the browser. */
export async function loadSavedStorage(): Promise<SavedStorage | null> {
  const row = await getSetting<Stored | null>(STORAGE_SETTING_KEY, parse, null);
  if (!row) return null;
  let secrets: Pick<SavedStorage, "accessKeyId" | "secretAccessKey" | "blobToken"> = {};
  if (row.enc) {
    try {
      secrets = decryptJson(row.enc);
    } catch {
      secrets = {}; // key rotated/corrupt: treated as not configured until re-entered
    }
  }
  return { ...row.public, ...secrets };
}

export async function saveStoredStorage(value: SavedStorage): Promise<void> {
  const { accessKeyId, secretAccessKey, blobToken, ...rest } = value;
  const hasSecrets = accessKeyId || secretAccessKey || blobToken;
  const stored: Stored = { public: rest, enc: hasSecrets ? encryptJson({ accessKeyId, secretAccessKey, blobToken }) : undefined };
  await setSetting(STORAGE_SETTING_KEY, stored);
  clearStorageEnvCache();
}

export async function clearStoredStorage(): Promise<void> {
  await setSetting(STORAGE_SETTING_KEY, { public: {} });
  clearStorageEnvCache();
}

const TTL_MS = 5_000; // short: other server instances only pick up a save after this
let cache: { at: number; env: Env } | undefined;

export function clearStorageEnvCache() {
  cache = undefined;
}

/** Env-like record = process.env overlaid with admin-saved settings. Cached briefly; cleared on save. */
export async function getStorageEnv(): Promise<Env> {
  if (cache && Date.now() - cache.at < TTL_MS) return cache.env;
  let saved: SavedStorage | null = null;
  try {
    saved = await loadSavedStorage();
  } catch {
    saved = null; // DB hiccup: fall back to env
  }
  const env = mergeStorageEnv(process.env as Env, saved);
  cache = { at: Date.now(), env };
  return env;
}
