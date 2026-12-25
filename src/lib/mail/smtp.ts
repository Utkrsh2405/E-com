import type { MailMessage } from "./templates";

export type SmtpConfig = {
  host: string;
  port: number;
  secure: "starttls" | "tls" | "none";
  username: string;
  password: string;
  fromEmail: string;
  fromName: string;
};

/** Gmail's fixed SMTP settings. Google shows app passwords in groups of four, so spaces are removed. */
export function gmailSmtp(address: string, appPassword: string, fromName: string): SmtpConfig | null {
  const password = appPassword.replace(/\s+/g, "");
  if (!password) return null;
  return { host: "smtp.gmail.com", port: 587, secure: "starttls", username: address, password, fromEmail: address, fromName };
}

export async function sendSmtp(c: SmtpConfig, msg: MailMessage): Promise<{ ok: boolean; error?: string }> {
  try {
    const nodemailer = await import("nodemailer");
    const transport = nodemailer.createTransport({
      host: c.host,
      port: c.port,
      secure: c.secure === "tls",
      requireTLS: c.secure === "starttls",
      ignoreTLS: c.secure === "none",
      auth: c.username ? { user: c.username, pass: c.password } : undefined,
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 10_000,
    });
    await transport.sendMail({
      // An object, not "Name <email>": a comma in the name would otherwise split it into two addresses.
      from: { name: c.fromName, address: c.fromEmail },
      to: msg.to,
      subject: msg.subject,
      text: msg.text,
      ...(msg.html ? { html: msg.html } : {}),
    });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: `smtp_error: ${err instanceof Error ? err.message : "send failed"}` };
  }
}
