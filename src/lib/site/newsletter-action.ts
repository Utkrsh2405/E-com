"use server";

import { headers } from "next/headers";
import { clientIp, limitBy } from "@/lib/rate-limit";
import { getSetting, setSetting } from "@/lib/settings/store";
import { NEWSLETTER_KEY, addSubscriber, emailSchema, parseSubscribers } from "./newsletter";
import { sendMail } from "@/lib/mail";
import { newsletterWelcomeEmail } from "@/lib/mail/templates";

export type NewsletterState = { ok?: string; error?: string } | undefined;

/** Public footer signup: validated, honeypot-protected, rate-limited per IP; stores deduped emails (capped). */
export async function subscribeNewsletter(_prev: NewsletterState, formData: FormData): Promise<NewsletterState> {
  // Honeypot: bots fill the hidden field; pretend success.
  if (String(formData.get("website") ?? "") !== "") return { ok: "Thanks for subscribing!" };
  const parsed = emailSchema.safeParse(String(formData.get("email") ?? ""));
  if (!parsed.success) return { error: "Enter a valid email address" };
  const ip = clientIp(await headers());
  const [perIp, global] = await Promise.all([limitBy("newsletter", ip, 5, 3600), limitBy("newsletter-all", "all", 300, 3600)]);
  if (!perIp || !global) return { error: "Too many attempts. Please try again later." };
  try {
    const current = parseSubscribers(await getSetting(NEWSLETTER_KEY, (v) => v, null));
    const res = addSubscriber(current, parsed.data);
    if (res.status === "full") return { error: "Signups are temporarily unavailable." };
    if (res.status === "added") {
      await setSetting(NEWSLETTER_KEY, { items: res.list });
      // Best-effort welcome email; never blocks or fails the signup.
      void sendMail({ to: parsed.data, ...newsletterWelcomeEmail() }).catch(() => {});
    }
    // Duplicates get the same message so the list cannot be probed for existing emails.
    return { ok: "Thanks for subscribing!" };
  } catch {
    return { error: "Could not subscribe right now. Please try again." };
  }
}
