import { timingSafeEqual, createHash } from "node:crypto";
import { iterateFeedRows, feedConfig } from "./query";
import type { FeedRow } from "./format";

/** Returns a 401 Response if ?token= does not match FEED_TOKEN (503 in production when unset); otherwise null. */
export function checkFeedToken(req: Request): Response | null {
  const expected = process.env.FEED_TOKEN;
  if (!expected) {
    // Fail closed in production: the full catalog walk must not be publicly triggerable.
    return process.env.NODE_ENV === "production"
      ? new Response("Feed not configured", { status: 503, headers: { "Cache-Control": "no-store" } })
      : null;
  }
  const given = new URL(req.url).searchParams.get("token") ?? "";
  // Hash both to equal length so timingSafeEqual never throws and length isn't leaked.
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(expected).digest();
  if (!timingSafeEqual(a, b)) {
    return new Response("Unauthorized", { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  return null;
}

export function streamFeed(opts: {
  contentType: string;
  header: string;
  footer: string;
  serialize: (r: FeedRow) => string;
}): Response {
  const encoder = new TextEncoder();
  const iter = iterateFeedRows();
  let started = false;
  const stream = new ReadableStream<Uint8Array>({
    async pull(c) {
      try {
        if (!started) {
          started = true;
          c.enqueue(encoder.encode(opts.header));
          return;
        }
        const next = await iter.next();
        if (next.done) {
          if (opts.footer) c.enqueue(encoder.encode(opts.footer));
          c.close();
          return;
        }
        c.enqueue(encoder.encode(next.value.map(opts.serialize).join("")));
      } catch (err) {
        console.error("feed stream failed", err instanceof Error ? err.message : "unknown");
        c.error(err);
      }
    },
    async cancel() {
      await iter.return(undefined);
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": opts.contentType,
      "Cache-Control": process.env.FEED_TOKEN
        ? "private, max-age=900"
        : "public, s-maxage=900, stale-while-revalidate=3600",
    },
  });
}

export { feedConfig };
