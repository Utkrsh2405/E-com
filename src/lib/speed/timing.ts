import { after } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { saveSample } from "./record";

function record(route: string, startedAt: number, status: number) {
  const value = Math.round((performance.now() - startedAt) * 10) / 10;
  try {
    // after(): runs once the response is sent, so measuring adds no latency.
    after(() => saveSample({ kind: "api", name: route, path: route.replace(/^[A-Z]+ /, ""), value, status }));
  } catch {
    // no request scope (tests, scripts): skip
  }
}

/**
 * Wraps a Route Handler and records how long it took and its status. `route` is a fixed pattern such as
 * "GET /api/v1/products/[id]" (never the real URL). The response and any thrown error pass through unchanged.
 */
export function withApiTiming<A extends unknown[], R extends Response>(route: string, handler: (...args: A) => R | Promise<R>): (...args: A) => Promise<R> {
  return async (...args: A): Promise<R> => {
    const startedAt = performance.now();
    try {
      const res = await handler(...args);
      record(route, startedAt, res.status);
      return res;
    } catch (e) {
      unstable_rethrow(e); // Next control flow (prerender bail-out, notFound, redirect) is not an error
      record(route, startedAt, 500);
      throw e;
    }
  };
}
