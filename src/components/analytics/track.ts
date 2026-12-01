"use client";

export type TrackEvent = "page_view" | "add_to_cart" | "checkout_step" | "purchase" | "heartbeat";

const KEY = "an_sid";

function dnt(): boolean {
  const n = navigator as Navigator & { globalPrivacyControl?: boolean };
  return n.doNotTrack === "1" || n.globalPrivacyControl === true;
}

export function getSessionId(): string | null {
  try {
    let id = sessionStorage.getItem(KEY);
    if (!id) {
      id = crypto.randomUUID();
      sessionStorage.setItem(KEY, id);
    }
    return id;
  } catch {
    return null;
  }
}

/** Fire-and-forget. Call from cart/checkout code: trackEvent("add_to_cart", { value: 49900 }). */
export function trackEvent(event: TrackEvent, extra: { value?: number; path?: string } = {}) {
  try {
    if (typeof window === "undefined" || dnt()) return;
    const sessionId = getSessionId();
    if (!sessionId) return;
    const sp = new URLSearchParams(window.location.search);
    const utm: Record<string, string> = {};
    for (const k of ["source", "medium", "campaign", "term", "content"]) {
      const v = sp.get(`utm_${k}`);
      if (v) utm[k] = v.slice(0, 200);
    }
    const payload: Record<string, unknown> = {
      event,
      sessionId,
      path: extra.path ?? window.location.pathname,
    };
    if (document.referrer) {
      try {
        const r = new URL(document.referrer);
        payload.referrer = (r.origin + r.pathname).slice(0, 500); // no query/hash (may contain PII)
      } catch {
        /* skip */
      }
    }
    if (Object.keys(utm).length) payload.utm = utm;
    if (typeof extra.value === "number") payload.value = Math.round(extra.value);
    const body = JSON.stringify(payload);
    if (navigator.sendBeacon?.("/api/track", new Blob([body], { type: "application/json" }))) return;
    void fetch("/api/track", {
      method: "POST",
      body,
      keepalive: true,
      headers: { "Content-Type": "application/json" },
    }).catch(() => {});
  } catch {
    /* never throw from tracking */
  }
}
