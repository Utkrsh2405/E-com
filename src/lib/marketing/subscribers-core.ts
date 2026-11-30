// PURE helpers for the newsletter subscriber list (StoreSetting 'newsletter-subscribers').

export const NEWSLETTER_KEY = "newsletter-subscribers";
export const MAX_SUBSCRIBERS = 20_000;

export type Subscriber = { email: string; at: string; source: string; unsubscribed?: boolean };

const EMAIL_RE = /^[^\s@<>,;"']+@[^\s@<>,;"']+\.[^\s@<>,;"']+$/;
export const normalizeSubscriberEmail = (e: string) => e.trim().toLowerCase();
export const isSubscriberEmail = (e: string) => e.length <= 254 && EMAIL_RE.test(e);

export function parseSubscribers(v: unknown): Subscriber[] {
  if (!Array.isArray(v)) return [];
  const out: Subscriber[] = [];
  for (const r of v) {
    if (!r || typeof r !== "object") continue;
    const { email, at, source, unsubscribed } = r as Record<string, unknown>;
    if (typeof email !== "string" || !isSubscriberEmail(email)) continue;
    out.push({
      email,
      at: typeof at === "string" ? at.slice(0, 30) : "",
      source: typeof source === "string" ? source.slice(0, 30) : "popup",
      ...(unsubscribed === true ? { unsubscribed: true } : {}),
    });
  }
  return out;
}

export type AddResult = { list: Subscriber[]; added: boolean; reason?: "duplicate" | "full" | "invalid" };

/** Dedupe (case-insensitive) and cap. A re-subscribe of an unsubscribed address is ignored (they opted out). */
export function addSubscriber(list: Subscriber[], emailRaw: string, source: string, now: Date): AddResult {
  const email = normalizeSubscriberEmail(emailRaw);
  if (!isSubscriberEmail(email)) return { list, added: false, reason: "invalid" };
  if (list.some((s) => normalizeSubscriberEmail(s.email) === email)) return { list, added: false, reason: "duplicate" };
  if (list.length >= MAX_SUBSCRIBERS) return { list, added: false, reason: "full" };
  return { list: [...list, { email, at: now.toISOString(), source: source.slice(0, 30) }], added: true };
}

export function markUnsubscribed(list: Subscriber[], emailRaw: string): { list: Subscriber[]; changed: boolean } {
  const email = normalizeSubscriberEmail(emailRaw);
  let changed = false;
  const next = list.map((s) => {
    if (normalizeSubscriberEmail(s.email) === email && !s.unsubscribed) {
      changed = true;
      return { ...s, unsubscribed: true };
    }
    return s;
  });
  return { list: changed ? next : list, changed };
}
