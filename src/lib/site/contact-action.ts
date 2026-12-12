"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { clientIp, limitBy } from "@/lib/rate-limit";
import { sendMail } from "@/lib/mail";
import { escapeHtml, singleLine } from "@/lib/mail/templates";
import { getStoreProfile } from "@/lib/orders/store-profile";
import { listActiveIntegrations } from "@/lib/integrations/store";

export type ContactState = { ok?: string; error?: string } | undefined;

const contactSchema = z.object({
  name: z.string().trim().min(1, "Enter your name").max(120),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(254)
    .regex(/^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]{2,}$/, "Enter a valid email address"),
  message: z.string().trim().min(1, "Enter a message").max(5000),
});

async function resolveRecipient(): Promise<string | undefined> {
  const profile = await getStoreProfile();
  if (profile.email) return profile.email;
  try {
    const rows = await listActiveIntegrations("EMAIL");
    for (const r of rows) {
      const from = String(r.settings.from_email ?? "");
      if (from) return from;
    }
  } catch {
    /* fall through */
  }
  return undefined;
}

/** Public "Contact us" form: validated, honeypot-protected, rate-limited per IP; emails the store's contact address. */
export async function submitContact(_prev: ContactState, formData: FormData): Promise<ContactState> {
  // Honeypot: bots fill the hidden field; pretend success.
  if (String(formData.get("website") ?? "") !== "") return { ok: "Thanks! We'll get back to you soon." };

  const parsed = contactSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    message: formData.get("message"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Please check your details." };

  const ip = clientIp(await headers());
  const [perIp, global] = await Promise.all([limitBy("contact", ip, 5, 3600), limitBy("contact-all", "all", 200, 3600)]);
  if (!perIp || !global) return { error: "Too many attempts. Please try again later." };

  const to = await resolveRecipient();
  if (!to) return { error: "Contact form is not available right now." };

  const { name, email, message } = parsed.data;
  const subject = `Contact form: ${singleLine(name)}`;
  const text = `From: ${name} <${email}>\n\n${message}`;
  const html = `<p>From: ${escapeHtml(name)} &lt;${escapeHtml(email)}&gt;</p><p>${escapeHtml(message).replace(/\n/g, "<br/>")}</p>`;

  const res = await sendMail({ to, subject, text, html });
  if (!res.ok) return { error: "Could not send your message right now. Please try again." };
  return { ok: "Thanks! We'll get back to you soon." };
}
