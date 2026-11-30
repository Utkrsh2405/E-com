import { createHash } from "node:crypto";
import { after } from "next/server";
import { z } from "zod";
import { clearCart, rateLimit, touchCart, touchSession } from "@/lib/analytics/store";
import { clientIp } from "@/lib/rate-limit";
import { forwardToTinybird } from "@/lib/analytics/sink";


const MAX_BODY = 4096;
const BOT_RE = /bot|crawl|spider|slurp|headless|lighthouse|preview|monitor|curl|wget|python-requests|httpclient|facebookexternalhit/i;

const short = z.string().max(200);
const schema = z
  .object({
    event: z.enum(["page_view", "add_to_cart", "checkout_step", "purchase", "heartbeat"]),
    sessionId: z.string().uuid(),
    path: z.string().max(500).startsWith("/"),
    referrer: z.string().max(500).optional(),
    utm: z
      .object({
        source: short.optional(),
        medium: short.optional(),
        campaign: short.optional(),
        term: short.optional(),
        content: short.optional(),
      })
      .strict()
      .optional(),
    value: z.number().int().min(0).max(1_000_000_000).optional(), // paise
  })
  .strict();

const noContent = () => new Response(null, { status: 204 });

export async function POST(request: Request) {
  try {
    if (request.headers.get("dnt") === "1" || request.headers.get("sec-gpc") === "1") return noContent();
    const ua = request.headers.get("user-agent") ?? "";
    if (!ua || BOT_RE.test(ua)) return noContent();
    if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY) return noContent();

    // Same-origin only (sendBeacon/fetch from our pages always send Origin on POST).
    const origin = request.headers.get("origin");
    const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
    if (origin) {
      let oh = "";
      try {
        oh = new URL(origin).host;
      } catch {
        return noContent();
      }
      if (!host || oh !== host) return noContent();
    }

    // Bounded read: never buffer more than MAX_BODY bytes (content-length may be absent/chunked).
    let text = "";
    if (request.body) {
      const reader = request.body.getReader();
      const chunks: Uint8Array[] = [];
      let total = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > MAX_BODY) {
          void reader.cancel().catch(() => {});
          return noContent();
        }
        chunks.push(value);
      }
      text = new TextDecoder().decode(Buffer.concat(chunks));
    }
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      return noContent();
    }
    const parsed = schema.safeParse(json);
    if (!parsed.success) return noContent();
    const e = parsed.data;
    if (e.path === "/admin" || e.path.startsWith("/admin/") || e.path.startsWith("/api/")) return noContent();

    // Rate limit per IP+session; the IP is hashed into the key and never stored or forwarded.
    const ip = clientIp(request.headers);
    const h = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 32);
    // Per-IP cap stops rotating random sessionIds from bypassing the per-session cap / inflating counts.
    if (!(await rateLimit(`ip:${h(ip)}`, 120, 60))) return noContent();
    if (!(await rateLimit(`s:${h(`${ip}|${e.sessionId}`)}`, 30, 60))) return noContent();

    await touchSession(e.sessionId);
    if (e.event === "add_to_cart" || e.event === "checkout_step") await touchCart(e.sessionId);
    if (e.event === "purchase") await clearCart(e.sessionId);
    // Revenue/orders are NOT counted from client events (spoofable); use recordPurchaseEvent().

    if (e.event !== "heartbeat") {
      let referrer: string | undefined;
      if (e.referrer) {
        try {
          const u = new URL(e.referrer);
          if (u.protocol === "http:" || u.protocol === "https:") referrer = u.origin + u.pathname; // drop query/hash (may hold PII)
        } catch {
          /* drop */
        }
      }
      const events = [
        {
          timestamp: new Date().toISOString(),
          event: e.event,
          sessionId: e.sessionId,
          path: e.path.split(/[?#]/)[0],
          referrer,
          utm: e.utm as Record<string, string> | undefined,
          valuePaise: e.value,
        },
      ];
      after(() => forwardToTinybird(events));
    }
  } catch {
    // swallow: tracking must never error to the client
  }
  return noContent();
}
