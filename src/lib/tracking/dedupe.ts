const mem = new Map<string, number>();

function redis() {
  const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
  return url && token ? { url, token } : null;
}

async function cmd(r: { url: string; token: string }, args: (string | number)[]) {
  const res = await fetch(r.url, {
    method: "POST",
    headers: { Authorization: `Bearer ${r.token}`, "Content-Type": "application/json" },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(3000),
  });
  if (!res.ok) throw new Error(`redis ${res.status}`);
  return ((await res.json()) as { result: unknown }).result;
}

/** Returns true if this caller claimed the key (first time within ttl). Falls back to in-memory on Redis failure. */
export async function claimOnce(key: string, ttlSeconds: number): Promise<boolean> {
  const r = redis();
  if (r) {
    try {
      return (await cmd(r, ["SET", key, "1", "NX", "EX", ttlSeconds])) === "OK";
    } catch {
      /* fall through to memory */
    }
  }
  const now = Date.now();
  for (const [k, exp] of mem) if (exp < now) mem.delete(k);
  if (mem.has(key)) return false;
  // Bound memory: evict oldest insertions (Map preserves insertion order).
  while (mem.size >= 5000) {
    const first = mem.keys().next().value;
    if (first === undefined) break;
    mem.delete(first);
  }
  mem.set(key, now + ttlSeconds * 1000);
  return true;
}

export async function releaseClaim(key: string): Promise<void> {
  mem.delete(key);
  const r = redis();
  if (!r) return;
  try {
    await cmd(r, ["DEL", key]);
  } catch {
    /* ignore */
  }
}
