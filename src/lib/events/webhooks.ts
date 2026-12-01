import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { lookup as dnsLookup } from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import { isIP } from "node:net";
import { z } from "zod";
import { decryptJson, encryptJson } from "@/lib/crypto";
import { db } from "@/lib/db";
import { updateBlob } from "./blob";
import { isBlockedIp, validateWebhookUrl } from "./ssrf";
import { EVENT_NAMES, type EventName, type EventPayloads } from "./types";

// Webhook config lives in a PageLayout row (type CUSTOM_PAGE, slug "__webhooks") because the schema has no table.
// Secrets are AES-GCM encrypted (secretEncrypted) and never sent to the client after creation.

const SLUG = "__webhooks";
const TIMEOUT_MS = 5000;
const MAX_RETRIES = 3; // retries after the first attempt
const BACKOFF_MS = [1000, 2000, 4000];

export const allowLocalTargets = () => process.env.NODE_ENV !== "production";

export type Webhook = {
  id: string;
  url: string;
  events: EventName[];
  secretEncrypted: string;
  isActive: boolean;
};

const webhookSchema = z.object({
  id: z.string().min(1),
  url: z.string().max(2048),
  events: z.array(z.enum(EVENT_NAMES)),
  secretEncrypted: z.string(),
  isActive: z.boolean(),
});

// ---------- storage ----------

export async function listWebhooks(): Promise<Webhook[]> {
  const row = await db.pageLayout.findUnique({ where: { type_slug: { type: "CUSTOM_PAGE", slug: SLUG } } });
  const parsed = z.array(webhookSchema).safeParse(row?.jsonBlocks);
  return parsed.success ? parsed.data : [];
}

/** Atomically (optimistic concurrency) mutates the webhook list. `fn` may be re-run on conflict, so keep it pure. */
export async function updateWebhooks<R>(fn: (list: Webhook[]) => { list: Webhook[] | null; result: R }): Promise<R> {
  return updateBlob(SLUG, (current) => {
    const parsed = z.array(webhookSchema).safeParse(current);
    const r = fn(parsed.success ? parsed.data : []);
    return r.list ? { write: true, value: r.list, result: r.result } : { write: false, result: r.result };
  });
}

export function generateSecret(): string {
  return `whsec_${randomBytes(24).toString("hex")}`;
}

export function encryptSecret(secret: string): string {
  return encryptJson(secret);
}

// ---------- delivery log (in memory, last 50, no bodies) ----------

export type DeliveryLogEntry = {
  id: string;
  at: string;
  webhookId: string;
  event: string;
  ok: boolean;
  attempts: number;
  httpStatus?: number;
  error?: string;
  durationMs: number;
};

const g = globalThis as unknown as { __webhookLog?: DeliveryLogEntry[] };
const log: DeliveryLogEntry[] = (g.__webhookLog ??= []);

function record(e: DeliveryLogEntry) {
  log.unshift(e);
  if (log.length > 50) log.length = 50;
}

export function recentDeliveries(): DeliveryLogEntry[] {
  return [...log];
}

// ---------- SSRF-safe transport ----------

type SendResult = { status: number };

/** Resolves the host, validates EVERY address, and returns one validated address to pin the connection to. */
async function resolveValidated(host: string, allowLocal: boolean): Promise<{ address: string; family: 4 | 6 }> {
  if (isIP(host)) {
    if (isBlockedIp(host, { allowLoopback: allowLocal })) throw new Error("Blocked address");
    return { address: host, family: isIP(host) === 6 ? 6 : 4 };
  }
  const addrs = await Promise.race([
    dnsLookup(host, { all: true, verbatim: true }),
    new Promise<never>((_, rej) => setTimeout(() => rej(new Error("DNS timeout")), TIMEOUT_MS).unref()),
  ]);
  if (!addrs.length) throw new Error("DNS returned no addresses");
  for (const a of addrs) {
    if (isBlockedIp(a.address, { allowLoopback: allowLocal && (host === "localhost" || host.endsWith(".localhost")) })) {
      throw new Error("Host resolves to a blocked address");
    }
  }
  return { address: addrs[0].address, family: addrs[0].family === 6 ? 6 : 4 };
}

async function postOnce(urlStr: string, body: string, headers: Record<string, string>): Promise<SendResult> {
  const allowLocal = allowLocalTargets();
  const check = validateWebhookUrl(urlStr, { allowLocal }); // re-validate at delivery time
  if (!check.ok) throw new Error(check.error);
  const { url, host } = check;
  const pinned = await resolveValidated(host, allowLocal);
  const mod = url.protocol === "https:" ? https : http;

  return new Promise<SendResult>((resolve, reject) => {
    const req = mod.request(
      {
        protocol: url.protocol,
        hostname: host, // keeps SNI / certificate verification against the real hostname
        port: url.port || undefined,
        path: `${url.pathname}${url.search}`,
        method: "POST",
        headers: { ...headers, "Content-Length": Buffer.byteLength(body).toString() },
        timeout: TIMEOUT_MS,
        // Connect only to the address we validated (defeats DNS rebinding between check and connect).
        lookup: (_h, opts, cb) => {
          const o = opts as { all?: boolean };
          if (o?.all) (cb as unknown as (e: null, a: { address: string; family: number }[]) => void)(null, [pinned]);
          else cb(null, pinned.address, pinned.family);
        },
      },
      (res) => {
        res.resume(); // discard body; redirects are never followed (no manual follow = "manual")
        res.on("end", () => resolve({ status: res.statusCode ?? 0 }));
        res.on("error", reject);
      },
    );
    req.on("timeout", () => req.destroy(new Error("Timeout after 5s")));
    // Hard wall-clock deadline: the socket timeout alone does not stop a slow-drip response.
    const deadline = setTimeout(() => req.destroy(new Error("Timeout after 5s")), TIMEOUT_MS);
    req.on("close", () => clearTimeout(deadline));
    req.on("error", reject);
    req.end(body);
  });
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export type DeliveryResult = { ok: boolean; attempts: number; httpStatus?: number; error?: string };

/** Signs and delivers one event to one webhook with retries. Never throws. */
export async function deliver(hook: Webhook, event: string, data: unknown): Promise<DeliveryResult> {
  const started = Date.now();
  const id = randomUUID();
  let attempts = 0;
  let httpStatus: number | undefined;
  let error: string | undefined;
  try {
    const secret = decryptJson<string>(hook.secretEncrypted);
    const body = JSON.stringify({ id, event, createdAt: new Date().toISOString(), data });
    for (let i = 0; i <= MAX_RETRIES; i++) {
      attempts++;
      const timestamp = Math.floor(Date.now() / 1000).toString();
      const signature = createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
      try {
        const r = await postOnce(hook.url, body, {
          "Content-Type": "application/json",
          "User-Agent": "storefront-webhooks/1",
          "X-Webhook-Id": id,
          "X-Timestamp": timestamp,
          "X-Signature": signature,
        });
        httpStatus = r.status;
        if (r.status >= 200 && r.status < 300) {
          error = undefined;
          break;
        }
        error = `HTTP ${r.status}`;
        if (r.status < 500 && r.status !== 429) break; // 3xx/4xx: not retryable
      } catch (e) {
        error = e instanceof Error ? e.message.slice(0, 200) : "Request failed";
        if (/blocked|not allowed|Only |Credentials|valid URL/i.test(error)) break; // policy failure: do not retry
      }
      if (i < MAX_RETRIES) await sleep(BACKOFF_MS[i]);
    }
  } catch {
    error = "Could not decrypt webhook secret";
  }
  const ok = !error && httpStatus !== undefined;
  record({ id, at: new Date().toISOString(), webhookId: hook.id, event, ok, attempts, httpStatus, error, durationMs: Date.now() - started });
  return { ok, attempts, httpStatus, error };
}

/** Called by the event bus. Fans the event out to every active, subscribed webhook; failures are isolated. */
export async function dispatchWebhooks<E extends EventName>(event: E, payload: EventPayloads[E]): Promise<void> {
  const hooks = (await listWebhooks()).filter((h) => h.isActive && h.events.includes(event));
  await Promise.allSettled(hooks.map((h) => deliver(h, event, payload)));
}
