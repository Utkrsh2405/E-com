import { ForbiddenError, requirePermission } from "@/lib/guard";
import { getLiveSnapshot } from "@/lib/analytics/snapshot";


const PUSH_MS = 5000;
const HEARTBEAT_MS = 15000;
const MAX_LIFETIME_MS = 10 * 60_000;
const MAX_PER_USER = 3;
const MAX_GLOBAL = 50;

// Per-instance concurrent SSE connection counters (module level). Every acquire is paired with exactly one release.
const perUser = new Map<string, number>();
let globalCount = 0;

function acquire(userId: string): (() => void) | null {
  const n = perUser.get(userId) ?? 0;
  if (n >= MAX_PER_USER || globalCount >= MAX_GLOBAL) return null;
  perUser.set(userId, n + 1);
  globalCount++;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    globalCount = Math.max(0, globalCount - 1);
    const left = (perUser.get(userId) ?? 1) - 1;
    if (left <= 0) perUser.delete(userId);
    else perUser.set(userId, left);
  };
}

export async function GET(request: Request) {
  let user: Awaited<ReturnType<typeof requirePermission>>;
  try {
    user = await requirePermission("reports:read");
  } catch (e) {
    const status =
      e instanceof ForbiddenError && e.message !== "Not authenticated"
        ? 403
        : 401;
    return new Response("Unauthorized", { status });
  }

  // Polling fallback for clients where EventSource is unavailable or failing.
  if (new URL(request.url).searchParams.get("snapshot") === "1") {
    return Response.json(await getLiveSnapshot(), {
      headers: { "Cache-Control": "no-store" },
    });
  }

  const release = acquire(user.id);
  if (!release) {
    return new Response("Too many live connections", {
      status: 429,
      headers: { "Retry-After": "10" },
    });
  }

  const encoder = new TextEncoder();
  const intervals: ReturnType<typeof setInterval>[] = [];
  let lifetime: ReturnType<typeof setTimeout> | undefined;
  let closed = false;

  const cleanup = () => {
    closed = true;
    intervals.forEach(clearInterval);
    intervals.length = 0;
    if (lifetime) clearTimeout(lifetime);
    release();
  };

  let stream: ReadableStream<Uint8Array>;
  try {
    stream = new ReadableStream<Uint8Array>({
      start(controller) {
        const close = () => {
          if (closed) return;
          cleanup();
          try {
            controller.close();
          } catch {
            /* already closed */
          }
        };
        const send = (chunk: string) => {
          if (closed) return;
          try {
            controller.enqueue(encoder.encode(chunk));
          } catch {
            close();
          }
        };
        const push = async () => {
          try {
            send(
              `event: snapshot\ndata: ${JSON.stringify(await getLiveSnapshot())}\n\n`,
            );
          } catch {
            send(`event: error\ndata: {}\n\n`);
          }
        };

        send("retry: 3000\n\n");
        void push();
        intervals.push(setInterval(() => void push(), PUSH_MS));
        intervals.push(setInterval(() => send(": hb\n\n"), HEARTBEAT_MS));
        lifetime = setTimeout(close, MAX_LIFETIME_MS);
        if (request.signal.aborted) close();
        else request.signal.addEventListener("abort", close);
      },
      cancel() {
        cleanup();
      },
    });
  } catch (e) {
    cleanup();
    throw e;
  }

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
