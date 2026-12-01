/** Cache-clear history kept in StoreSetting 'cache-log' (last 20 entries, newest first). */
export const CACHE_LOG_KEY = "cache-log";
export const CACHE_LOG_MAX = 20;

export type CacheLogEntry = { at: string; by: string; action: string; detail: string };

export function parseCacheLog(v: unknown): CacheLogEntry[] {
  const items = v && typeof v === "object" && Array.isArray((v as { items?: unknown }).items) ? (v as { items: unknown[] }).items : [];
  const out: CacheLogEntry[] = [];
  for (const i of items) {
    const o = i as Partial<CacheLogEntry> | null;
    if (o && typeof o.at === "string" && typeof o.by === "string" && typeof o.action === "string" && typeof o.detail === "string") {
      out.push({ at: o.at.slice(0, 40), by: o.by.slice(0, 80), action: o.action.slice(0, 60), detail: o.detail.slice(0, 200) });
    }
  }
  return out.slice(0, CACHE_LOG_MAX);
}

/** Pure: newest first, capped. */
export function appendCacheLog(list: CacheLogEntry[], entry: CacheLogEntry): CacheLogEntry[] {
  return [entry, ...list].slice(0, CACHE_LOG_MAX);
}

