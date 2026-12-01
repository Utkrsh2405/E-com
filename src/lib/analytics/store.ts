// Ephemeral live-analytics store. Redis (Upstash-style REST) with in-memory fallback for dev.
// Stores only random sessionIds, order ids and amounts. Never IPs or PII. Server-only module.

type Cmd = (string | number)[];

const REDIS_URL = () => (process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL)?.replace(/\/$/, "");
const REDIS_TOKEN = () => process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;

export const ACTIVE_WINDOW_MS = 5 * 60_000;
export const CART_WINDOW_MS = 30 * 60_000;

// In-memory fallback implementing the subset of commands used.
interface Mem {
  z: Map<string, Map<string, number>>;
  l: Map<string, string[]>;
  n: Map<string, { v: number; exp?: number }>;
}
const g = globalThis as unknown as { __analyticsMem?: Mem };
const mem: Mem = (g.__analyticsMem ??= { z: new Map(), l: new Map(), n: new Map() });

function memRun(cmd: Cmd): unknown {
  const [op, key, ...a] = cmd as [string, string, ...(string | number)[]];
  const name = op.toUpperCase();
  const now = Date.now();
  switch (name) {
    case "ZADD": {
      const z = mem.z.get(key) ?? new Map<string, number>();
      z.set(String(a[1]), Number(a[0]));
      mem.z.set(key, z);
      return 1;
    }
    case "ZREM":
      mem.z.get(key)?.delete(String(a[0]));
      return 1;
    case "ZREMRANGEBYSCORE": {
      const z = mem.z.get(key);
      if (!z) return 0;
      const max = Number(a[1]);
      let removed = 0;
      for (const [m, s] of z) {
        if (s <= max) {
          z.delete(m);
          removed++;
        }
      }
      return removed;
    }
    case "ZCARD":
      return mem.z.get(key)?.size ?? 0;
    case "LPUSH": {
      const l = mem.l.get(key) ?? [];
      l.unshift(String(a[0]));
      mem.l.set(key, l);
      return l.length;
    }
    case "LTRIM": {
      const l = mem.l.get(key);
      if (l) mem.l.set(key, l.slice(Number(a[0]), Number(a[1]) + 1));
      return "OK";
    }
    case "LRANGE": {
      const l = mem.l.get(key) ?? [];
      return l.slice(Number(a[0]), Number(a[1]) + 1);
    }
    case "INCRBY":
    case "INCR": {
      const cur = mem.n.get(key);
      const base = cur && (!cur.exp || cur.exp > now) ? cur : { v: 0, exp: undefined };
      base.v += name === "INCR" ? 1 : Number(a[0]);
      mem.n.set(key, base);
      return base.v;
    }
    case "EXPIRE": {
      const cur = mem.n.get(key);
      if (cur) cur.exp = now + Number(a[0]) * 1000;
      return 1;
    }
    case "GET": {
      const cur = mem.n.get(key);
      return cur && (!cur.exp || cur.exp > now) ? String(cur.v) : null;
    }
    default:
      return null;
  }
}

// Bound memory: sweep expired counters and cap key counts (rate-limit keys are attacker-influenced).
const MAX_KEYS = 20_000;
let lastSweep = 0;
function sweepMem() {
  const now = Date.now();
  if (now - lastSweep < 30_000 && mem.n.size < MAX_KEYS) return;
  lastSweep = now;
  for (const [k, v] of mem.n) if (v.exp && v.exp <= now) mem.n.delete(k);
  if (mem.n.size > MAX_KEYS) {
    for (const k of mem.n.keys()) {
      if (mem.n.size <= MAX_KEYS / 2) break;
      // Never evict live rate-limit counters (attacker key churn would reset their own limits).
      if (!k.startsWith("an:rl:")) mem.n.delete(k);
    }
  }
  for (const [k, z] of mem.z) {
    for (const [m, s] of z) if (s < now - CART_WINDOW_MS) z.delete(m);
    if (z.size === 0) mem.z.delete(k);
    else if (z.size > MAX_KEYS) {
      for (const m of z.keys()) {
        if (z.size <= MAX_KEYS) break;
        z.delete(m);
      }
    }
  }
}

async function redisPipeline(cmds: Cmd[]): Promise<unknown[]> {
  const res = await fetch(`${REDIS_URL()}/pipeline`, {
    method: "POST",
    headers: { Authorization: `Bearer ${REDIS_TOKEN()}`, "Content-Type": "application/json" },
    body: JSON.stringify(cmds),
    cache: "no-store",
    signal: AbortSignal.timeout(3000),
  });
  if (!res.ok) throw new Error(`redis ${res.status}`);
  const out = (await res.json()) as { result?: unknown; error?: string }[];
  return out.map((r) => r.result ?? null);
}

/** Run commands in order; falls back to memory when Redis is unset or fails. */
let warnedNoRedis = false;
async function run(cmds: Cmd[], failClosed = false): Promise<unknown[]> {
  if (REDIS_URL() && REDIS_TOKEN()) {
    try {
      return await redisPipeline(cmds);
    } catch {
      // Security counters must not silently degrade to per-instance memory in production.
      if (failClosed && process.env.NODE_ENV === "production") throw new Error("rate-limit backend unavailable");
      // otherwise fall through to memory (degraded, per-instance)
    }
  } else if (failClosed && process.env.NODE_ENV === "production" && !warnedNoRedis) {
    warnedNoRedis = true;
    console.warn("[rate-limit] UPSTASH_REDIS_REST_* unset in production: limits are per-instance only. Configure Redis.");
  }
  sweepMem();
  return cmds.map(memRun);
}

const K_ACTIVE = "an:active";
const K_CARTS = "an:carts";
const K_ORDERS = "an:orders";
// Day boundary in IST so Redis fallback counters match the Postgres aggregate.
const dayKey = (d = new Date()) =>
  new Date(d.getTime() + 5.5 * 3600_000).toISOString().slice(0, 10).replace(/-/g, "");

export async function touchSession(sessionId: string, now = Date.now()) {
  await run([
    ["ZADD", K_ACTIVE, now, sessionId],
    ["ZREMRANGEBYSCORE", K_ACTIVE, "-inf", now - ACTIVE_WINDOW_MS],
  ]);
}

export async function touchCart(sessionId: string, now = Date.now()) {
  await run([
    ["ZADD", K_CARTS, now, sessionId],
    ["ZREMRANGEBYSCORE", K_CARTS, "-inf", now - CART_WINDOW_MS],
  ]);
}

export async function clearCart(sessionId: string) {
  await run([["ZREM", K_CARTS, sessionId]]);
}

/** Call server-side when an order is confirmed paid (trusted; clients cannot spoof this). */
export async function recordPurchaseEvent(orderId: string, valuePaise: number) {
  if (!Number.isFinite(valuePaise) || valuePaise < 0) return;
  const day = dayKey();
  const v = Math.round(valuePaise);
  const entry = JSON.stringify({ orderId, valuePaise: v, ts: Date.now() });
  try {
    if (typeof orderId !== "string" || !orderId || orderId.length > 100) return;
    // Idempotent: webhook retries must not double count.
    const [seen] = await run([
      ["INCR", `an:seen:${orderId}`],
      ["EXPIRE", `an:seen:${orderId}`, 172800],
    ]);
    if (Number(seen) > 1) return;
    await run([
      ["LPUSH", K_ORDERS, entry],
      ["LTRIM", K_ORDERS, 0, 49],
      ["INCRBY", `an:rev:${day}`, v],
      ["EXPIRE", `an:rev:${day}`, 172800],
      ["INCR", `an:ord:${day}`],
      ["EXPIRE", `an:ord:${day}`, 172800],
    ]);
  } catch {
    // analytics must never break order flow
  }
}

export async function getLiveCounts(now = Date.now()) {
  const day = dayKey();
  const r = await run([
    ["ZREMRANGEBYSCORE", K_ACTIVE, "-inf", now - ACTIVE_WINDOW_MS],
    ["ZREMRANGEBYSCORE", K_CARTS, "-inf", now - CART_WINDOW_MS],
    ["ZCARD", K_ACTIVE],
    ["ZCARD", K_CARTS],
    ["GET", `an:rev:${day}`],
    ["GET", `an:ord:${day}`],
  ]);
  return {
    activeUsers: Number(r[2] ?? 0),
    activeCarts: Number(r[3] ?? 0),
    revenueTodayPaise: Number(r[4] ?? 0),
    ordersToday: Number(r[5] ?? 0),
  };
}

export interface RecentOrder {
  orderId: string;
  valuePaise: number;
  ts: number;
}

export async function getRecentOrders(limit = 10): Promise<RecentOrder[]> {
  const [raw] = await run([["LRANGE", K_ORDERS, 0, limit - 1]]);
  const out: RecentOrder[] = [];
  for (const s of (raw as string[] | null) ?? []) {
    try {
      const o = JSON.parse(s) as RecentOrder;
      if (typeof o.orderId === "string" && typeof o.valuePaise === "number") out.push(o);
    } catch {
      /* skip */
    }
  }
  return out;
}

/** Fixed-window rate limit. Returns true if allowed. Key must already be hashed (no raw IP). */
export async function rateLimit(key: string, limit: number, windowSec: number): Promise<boolean> {
  const bucket = Math.floor(Date.now() / (windowSec * 1000));
  const k = `an:rl:${key}:${bucket}`;
  try {
    const [n] = await run(
      [
        ["INCR", k],
        ["EXPIRE", k, windowSec * 2],
      ],
      true,
    );
    return Number(n) <= limit;
  } catch {
    return false; // fail closed when the shared store is down in production
  }
}
