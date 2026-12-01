import { after } from "next/server";
import type { EventHandler, EventName, EventPayloads } from "./types";

export { EVENT_NAMES } from "./types";
export type { EventName, EventPayloads } from "./types";

// In-process event bus. emit() never throws and never makes the caller wait: handlers run after the response
// (next/server after()) or, outside a request scope, as a detached promise. Each handler is isolated.

type AnyHandler = (event: EventName, payload: never) => void | Promise<void>;
const globalForBus = globalThis as unknown as { __eventHandlers?: Set<AnyHandler> };
const handlers: Set<AnyHandler> = (globalForBus.__eventHandlers ??= new Set());

/** Subscribe to all events (filter inside the handler). Returns an unsubscribe function. */
export function onEvent(handler: EventHandler): () => void {
  handlers.add(handler as unknown as AnyHandler);
  return () => handlers.delete(handler as unknown as AnyHandler);
}

async function runAll<E extends EventName>(event: E, payload: EventPayloads[E]) {
  // Built-in subscriber: outbound webhooks (lazy import keeps the emitter's import graph light).
  const builtins: AnyHandler[] = [
    async (e, p) => {
      const { dispatchWebhooks } = await import("./webhooks");
      await dispatchWebhooks(e, p as EventPayloads[EventName]);
    },
  ];
  await Promise.allSettled(
    [...builtins, ...handlers].map(async (h) => {
      try {
        await (h as unknown as EventHandler<E>)(event, payload);
      } catch (err) {
        console.error(`[events] handler failed for ${event}:`, err instanceof Error ? err.message : "unknown error");
      }
    }),
  );
}

/** Fire-and-forget. Safe to call from Server Actions, Route Handlers and webhooks; never awaited on the hot path. */
export function emit<E extends EventName>(event: E, payload: EventPayloads[E]): void {
  const work = () => runAll(event, payload);
  try {
    after(work);
  } catch {
    // Not inside a request scope (scripts, tests, cron): detach.
    void work().catch(() => {});
  }
}
