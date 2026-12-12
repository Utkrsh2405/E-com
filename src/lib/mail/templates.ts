// Pure email templates. Every interpolated value is HTML-escaped.
export type MailMessage = { to: string; subject: string; text: string; html?: string };

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);
}

/** Strip CR/LF so values cannot inject headers when used in subjects. */
export function singleLine(s: string): string {
  return s.replace(/[\r\n]+/g, " ").trim();
}

function layout(title: string, bodyHtml: string): string {
  return `<!doctype html><html><body style="margin:0;background:#f4f5f7;font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#111827">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" style="max-width:480px;background:#ffffff;border-radius:12px;padding:32px" cellspacing="0" cellpadding="0"><tr><td>
<h1 style="font-size:20px;margin:0 0 16px">${escapeHtml(title)}</h1>${bodyHtml}
</td></tr></table></td></tr></table></body></html>`;
}

const PURPOSE_COPY: Record<string, { subject: string; lead: string }> = {
  LOGIN: { subject: "Your sign-in code", lead: "Use this code to sign in." },
  VERIFY_EMAIL: { subject: "Verify your email", lead: "Use this code to verify your email address." },
  RESET_PASSWORD: { subject: "Your password reset code", lead: "Use this code to reset your password." },
  CHANGE_EMAIL: { subject: "Confirm your new email", lead: "Use this code to confirm your new email address." },
};

export function otpEmail(code: string, purpose: string, ttlMinutes: number): Omit<MailMessage, "to"> {
  const c = PURPOSE_COPY[purpose] ?? PURPOSE_COPY.LOGIN;
  const safeCode = code.replace(/[^0-9]/g, "").slice(0, 8);
  const ttl = Math.max(1, Math.floor(ttlMinutes) || 10);
  const text = `${c.lead}\n\n${safeCode}\n\nThis code expires in ${ttl} minutes. If you did not request it, you can ignore this email. Never share this code with anyone.`;
  const html = layout(
    c.subject,
    `<p style="margin:0 0 16px;font-size:15px;line-height:1.5">${escapeHtml(c.lead)}</p>
<p style="margin:0 0 16px;font-size:32px;letter-spacing:8px;font-weight:700;font-family:ui-monospace,Menlo,Consolas,monospace">${escapeHtml(safeCode)}</p>
<p style="margin:0;font-size:13px;line-height:1.5;color:#6b7280">This code expires in ${ttl} minutes. If you did not request it, you can ignore this email. Never share this code with anyone.</p>`,
  );
  return { subject: c.subject, text, html };
}

export function inviteEmail(name: string, url?: string): Omit<MailMessage, "to"> {
  const n = singleLine(name) || "there";
  const link = url && /^https?:\/\//i.test(url) ? url : undefined;
  const text = `Hi ${n},\n\nYou have been invited to join the team.${link ? `\n\nGet started: ${link}` : "\n\nSign in with your email address to get started."}`;
  const html = layout(
    "You have been invited",
    `<p style="margin:0 0 16px;font-size:15px;line-height:1.5">Hi ${escapeHtml(n)}, you have been invited to join the team.</p>${
      link
        ? `<p style="margin:0"><a href="${escapeHtml(link)}" style="display:inline-block;background:#2563eb;color:#fff;text-decoration:none;padding:10px 18px;border-radius:8px;font-size:14px">Get started</a></p>`
        : `<p style="margin:0;font-size:14px;color:#6b7280">Sign in with your email address to get started.</p>`
    }`,
  );
  return { subject: "You have been invited", text, html };
}

export type OrderConfirmationItem = { title: string; quantity: number; priceLabel: string };

/** Order-confirmation email sent once per order (number, items, total, shipping method). */
export function orderConfirmationEmail(order: {
  number: string;
  totalLabel: string;
  shippingMethod?: string;
  items: OrderConfirmationItem[];
}): Omit<MailMessage, "to"> {
  const number = singleLine(order.number);
  const shipping = order.shippingMethod ? singleLine(order.shippingMethod) : undefined;
  const subject = `Order confirmed - #${number}`;
  const lines = order.items.map((it) => `- ${it.title} x${it.quantity} (${it.priceLabel})`).join("\n");
  const text = `Thanks for your order!\n\nOrder #${number}\n\n${lines}\n\nTotal: ${order.totalLabel}${
    shipping ? `\nShipping: ${shipping}` : ""
  }\n\nWe will email you again once it ships.`;
  const rows = order.items
    .map(
      (it) =>
        `<tr><td style="padding:6px 0;font-size:14px">${escapeHtml(it.title)} &times;${it.quantity}</td><td style="padding:6px 0;font-size:14px;text-align:right;white-space:nowrap">${escapeHtml(it.priceLabel)}</td></tr>`,
    )
    .join("");
  const html = layout(
    "Order confirmed",
    `<p style="margin:0 0 16px;font-size:15px;line-height:1.5">Thanks for your order! Here is a summary of order <strong>#${escapeHtml(number)}</strong>.</p>
<table role="presentation" width="100%" style="border-collapse:collapse;margin:0 0 16px">${rows}</table>
<p style="margin:0 0 8px;font-size:15px;font-weight:700">Total: ${escapeHtml(order.totalLabel)}</p>
${shipping ? `<p style="margin:0 0 16px;font-size:13px;color:#6b7280">Shipping: ${escapeHtml(shipping)}</p>` : ""}
<p style="margin:0;font-size:13px;line-height:1.5;color:#6b7280">We will email you again once your order ships.</p>`,
  );
  return { subject, text, html };
}

export function newsletterWelcomeEmail(): Omit<MailMessage, "to"> {
  const text = "Thanks for subscribing! You will hear from us with new arrivals, offers and updates.";
  const html = layout(
    "You're subscribed!",
    `<p style="margin:0;font-size:15px;line-height:1.5">Thanks for subscribing! You will hear from us with new arrivals, offers and updates.</p>`,
  );
  return { subject: "You're subscribed!", text, html };
}

export function passwordChangedEmail(): Omit<MailMessage, "to"> {
  const text =
    "Your password was just changed. If this was you, no action is needed. If it was not you, reset your password immediately and contact support.";
  const html = layout(
    "Your password was changed",
    `<p style="margin:0;font-size:15px;line-height:1.5">Your password was just changed. If this was you, no action is needed. If it was not you, reset your password immediately and contact support.</p>`,
  );
  return { subject: "Your password was changed", text, html };
}
