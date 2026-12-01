import { z } from "zod";

/**
 * Newsletter subscribers kept in StoreSetting 'newsletter-subscribers' as { items: {e, at}[] } (capped).
 * LIMITATION: this is a lightweight capture list (read-modify-write, not atomic; concurrent signups may drop
 * an entry in rare races) - connect a real ESP for production campaigns. Pure helpers live here for testing.
 */
export const NEWSLETTER_KEY = "newsletter-subscribers";
export const NEWSLETTER_CAP = 5000;

export type Subscriber = { e: string; at: string };

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .regex(/^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]{2,}$/, "Enter a valid email address");

export function parseSubscribers(v: unknown): Subscriber[] {
  const items = v && typeof v === "object" && Array.isArray((v as { items?: unknown }).items) ? (v as { items: unknown[] }).items : [];
  const out: Subscriber[] = [];
  for (const i of items) {
    if (i && typeof i === "object" && typeof (i as Subscriber).e === "string" && typeof (i as Subscriber).at === "string") {
      out.push({ e: (i as Subscriber).e, at: (i as Subscriber).at });
    }
  }
  return out.slice(0, NEWSLETTER_CAP);
}

export type AddResult = { list: Subscriber[]; status: "added" | "duplicate" | "full" };

/** Dedupes case-insensitively; refuses new entries when the cap is reached. */
export function addSubscriber(list: Subscriber[], email: string, now = new Date(), cap = NEWSLETTER_CAP): AddResult {
  const e = email.trim().toLowerCase();
  if (list.some((s) => s.e === e)) return { list, status: "duplicate" };
  if (list.length >= cap) return { list, status: "full" };
  return { list: [...list, { e, at: now.toISOString() }], status: "added" };
}
