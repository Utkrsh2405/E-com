import { after } from "next/server";
import { clientIp, limitBy } from "@/lib/rate-limit";
import { isExcludedPath, normalizePagePath } from "@/lib/speed/paths";
import { deviceFromUserAgent, vitalSchema } from "@/lib/speed/payload";
import { saveSample } from "@/lib/speed/record";

const MAX_BODY = 1024;
const BOT_RE = /bot|crawl|spider|slurp|headless|lighthouse|preview|monitor|curl|wget|python-requests|httpclient|facebookexternalhit/i;

const noContent = () => new Response(null, { status: 204 });

/** Anonymous Web Vitals from real visitors. Stores no IP, session id or query string. Always answers 204. */
export async function POST(request: Request) {
  try {
    if (request.headers.get("dnt") === "1" || request.headers.get("sec-gpc") === "1") return noContent();
    const ua = request.headers.get("user-agent") ?? "";
    if (!ua || BOT_RE.test(ua)) return noContent();
    if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY) return noContent();

    const origin = request.headers.get("origin");
    const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
    if (origin && (!host || new URL(origin).host !== host)) return noContent();

    // Bounded read: content-length may be absent or wrong.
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

    const parsed = vitalSchema.safeParse(JSON.parse(text));
    if (!parsed.success || isExcludedPath(parsed.data.path)) return noContent();
    // The IP is only hashed into the rate-limit key, never stored.
    if (!(await limitBy("vitals", clientIp(request.headers), 60, 60))) return noContent();

    const { name, value, path } = parsed.data;
    after(() => saveSample({ kind: "vital", name, value, path: normalizePagePath(path), device: deviceFromUserAgent(ua) }));
  } catch {
    // swallow: metrics must never error to the client
  }
  return noContent();
}
