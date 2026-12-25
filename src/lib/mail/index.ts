import { cacheLife, cacheTag } from "next/cache";
import { getActiveIntegration, listActiveIntegrations } from "@/lib/integrations/store";
import { gmailSmtp, sendSmtp, type SmtpConfig } from "./smtp";
import { singleLine, type MailMessage } from "./templates";

export { otpEmail, inviteEmail, passwordChangedEmail } from "./templates";
export type { MailMessage } from "./templates";

const PROVIDERS = ["resend", "sendgrid", "brevo", "gmail", "smtp"] as const;
type Active =
  | { provider: "resend" | "sendgrid" | "brevo"; apiKey: string; fromEmail: string; fromName: string }
  | (SmtpConfig & { provider: "smtp" });

const EMAIL_RE = /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/;

async function activeProvider(): Promise<Active | null> {
  for (const provider of PROVIDERS) {
    try {
      const i = await getActiveIntegration("EMAIL", provider);
      if (!i) continue;
      const fromEmail = String(i.settings.from_email ?? "");
      if (!EMAIL_RE.test(fromEmail)) continue;
      const fromName = singleLine(String(i.settings.from_name ?? ""));
      if (provider === "gmail") {
        const smtp = gmailSmtp(fromEmail, i.credentials.password ?? "", fromName);
        if (!smtp) continue;
        return { provider: "smtp", ...smtp };
      }
      if (provider === "smtp") {
        const host = String(i.settings.host ?? "");
        const port = Number(i.settings.port ?? 0);
        const secureRaw = String(i.settings.secure ?? "starttls");
        const secure: "starttls" | "tls" | "none" = secureRaw === "tls" || secureRaw === "none" ? secureRaw : "starttls";
        if (!host || !Number.isInteger(port) || port < 1 || port > 65535) continue;
        return {
          provider,
          host,
          port,
          secure,
          username: String(i.credentials.username ?? ""),
          password: String(i.credentials.password ?? ""),
          fromEmail,
          fromName,
        };
      }
      const apiKey = i.credentials.api_key ?? i.credentials.apiKey ?? "";
      if (!apiKey) continue;
      return { provider, apiKey, fromEmail, fromName };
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
      if (!EMAIL_RE.test(String(i.settings.from_email ?? ""))) return false;
      if (i.provider === "gmail") return !!i.credentials.password;
      if (i.provider === "smtp") return !!i.settings.host && !!i.settings.port;
      const apiKey = i.credentials.api_key ?? i.credentials.apiKey ?? "";
      return !!apiKey;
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
  if (a.provider === "smtp") return sendSmtp(a, { ...msg, to, subject });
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
