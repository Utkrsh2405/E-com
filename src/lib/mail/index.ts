import { cacheLife, cacheTag } from "next/cache";
import { getActiveIntegration, listActiveIntegrations } from "@/lib/integrations/store";
import { singleLine, type MailMessage } from "./templates";

export { otpEmail, inviteEmail, passwordChangedEmail } from "./templates";
export type { MailMessage } from "./templates";

const PROVIDERS = ["resend", "sendgrid", "brevo"] as const;
type Provider = (typeof PROVIDERS)[number];
type Active = { provider: Provider; apiKey: string; fromEmail: string; fromName: string };

const EMAIL_RE = /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/;

async function activeProvider(): Promise<Active | null> {
  for (const provider of PROVIDERS) {
    try {
      const i = await getActiveIntegration("EMAIL", provider);
      if (!i) continue;
      const apiKey = i.credentials.api_key ?? i.credentials.apiKey ?? "";
      const fromEmail = String(i.settings.from_email ?? "");
      if (!apiKey || !EMAIL_RE.test(fromEmail)) continue;
      return { provider, apiKey, fromEmail, fromName: singleLine(String(i.settings.from_name ?? "")) };
    } catch {
      /* unreadable integration row: try the next one */
    }
  }
  return null;
}

const devConsole = () => process.env.NODE_ENV !== "production";

/** One cached read of the active EMAIL integrations; returns only a boolean (decrypted secrets never leave this scope). */
async function emailProviderConfigured(): Promise<boolean> {
  "use cache";
  cacheTag("integrations-email");
  cacheLife("minutes");
  try {
    const rows = await listActiveIntegrations("EMAIL");
    return rows.some((i) => {
      if (!(PROVIDERS as readonly string[]).includes(i.provider)) return false;
      const apiKey = i.credentials.api_key ?? i.credentials.apiKey ?? "";
      return !!apiKey && EMAIL_RE.test(String(i.settings.from_email ?? ""));
    });
  } catch {
    return false;
  }
}

export async function isMailConfigured(): Promise<boolean> {
  return devConsole() || (await emailProviderConfigured());
}

async function post(url: string, headers: Record<string, string>, body: unknown): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });
    return res.ok ? { ok: true } : { ok: false, error: `provider_http_${res.status}` };
  } catch {
    return { ok: false, error: "provider_unreachable" };
  }
}

export async function sendMail(msg: MailMessage): Promise<{ ok: boolean; error?: string }> {
  const to = msg.to.trim();
  if (!EMAIL_RE.test(to)) return { ok: false, error: "invalid_recipient" };
  const subject = singleLine(msg.subject);
  const a = await activeProvider();
  if (!a) {
    if (!devConsole()) return { ok: false, error: "mail_not_configured" };
    // Dev-only driver: prints the message (including any OTP) to the server console. Never runs in production.
    console.log(`\n[mail:console] to=${to}\nsubject: ${subject}\n${msg.text}\n`);
    return { ok: true };
  }
  const from = a.fromName ? `${a.fromName.replace(/[<>"]/g, "")} <${a.fromEmail}>` : a.fromEmail;
  if (a.provider === "resend") {
    return post("https://api.resend.com/emails", { authorization: `Bearer ${a.apiKey}` }, {
      from, to: [to], subject, text: msg.text, ...(msg.html ? { html: msg.html } : {}),
    });
  }
  if (a.provider === "sendgrid") {
    const content = [{ type: "text/plain", value: msg.text }, ...(msg.html ? [{ type: "text/html", value: msg.html }] : [])];
    return post("https://api.sendgrid.com/v3/mail/send", { authorization: `Bearer ${a.apiKey}` }, {
      personalizations: [{ to: [{ email: to }] }],
      from: { email: a.fromEmail, ...(a.fromName ? { name: a.fromName } : {}) },
      subject,
      content,
    });
  }
  return post("https://api.brevo.com/v3/smtp/email", { "api-key": a.apiKey }, {
    sender: { email: a.fromEmail, ...(a.fromName ? { name: a.fromName } : {}) },
    to: [{ email: to }],
    subject,
    textContent: msg.text,
    ...(msg.html ? { htmlContent: msg.html } : {}),
  });
}
