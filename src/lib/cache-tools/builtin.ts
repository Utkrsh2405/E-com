import { registerCache } from "./registry";

/**
 * Built-in registrations for caches reachable without editing other modules.
 * - analytics live store (in-memory fallback only): clears live-session sorted sets and lists. The counter map (which
 *   also backs rate limiting) is deliberately NOT cleared, so clearing caches can never reset abuse protection.
 * Other module-level caches (money formatters, shiprocket token, tracking dedupe...) should call registerCache() from
 * their own modules; they are not exported, so they cannot be registered from here.
 */
type AnalyticsMem = { z: Map<string, unknown>; l: Map<string, unknown>; n: Map<string, unknown> };

export function registerBuiltinCaches(): void {
  registerCache("analytics-live", "Live analytics (in-memory fallback)", () => {
    const mem = (globalThis as unknown as { __analyticsMem?: AnalyticsMem }).__analyticsMem;
    mem?.z.clear();
    mem?.l.clear();
  });
}
