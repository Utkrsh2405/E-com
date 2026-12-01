/**
 * Registry of in-memory caches that can be cleared from /admin/tools/cache.
 * Any module that keeps a module-level Map/cache can opt in:
 *
 *   import { registerCache } from "@/lib/cache-tools/registry";
 *   registerCache("plugins", "Plugin manifest cache", () => cache.clear());
 *
 * NOTE: in-memory caches are per server instance. On serverless/multi-instance hosts only the instance that handles
 * the admin request is cleared; others expire on their own TTL or on the next deploy/cold start.
 * Never register rate-limit counters or anything security relevant.
 */
export type CacheEntry = { id: string; label: string; clear: () => void | Promise<void> };

const g = globalThis as unknown as { __cacheRegistry?: Map<string, CacheEntry> };
const registry: Map<string, CacheEntry> = (g.__cacheRegistry ??= new Map());

export function registerCache(id: string, label: string, clear: () => void | Promise<void>): void {
  if (!/^[a-z0-9][a-z0-9-]{0,60}$/.test(id)) throw new Error(`Invalid cache id: ${id}`);
  registry.set(id, { id, label, clear });
}

export const listCaches = (): { id: string; label: string }[] => [...registry.values()].map(({ id, label }) => ({ id, label }));

export type ClearOutcome = { id: string; label: string; ok: boolean };

/** Clears every registered cache (or just `only`); a failing clear function never stops the others. */
export async function clearMemoryCaches(only?: string[]): Promise<ClearOutcome[]> {
  const out: ClearOutcome[] = [];
  for (const e of registry.values()) {
    if (only && !only.includes(e.id)) continue;
    try {
      await e.clear();
      out.push({ id: e.id, label: e.label, ok: true });
    } catch {
      out.push({ id: e.id, label: e.label, ok: false });
    }
  }
  return out;
}
