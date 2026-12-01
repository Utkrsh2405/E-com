import { escapeHtml, singleLine } from "@/lib/mail/templates";

// Built-in recovery email (used when renderTemplate('abandoned-checkout') is unavailable or fails).
// PURE: every interpolated value is escaped; URLs must be http(s).

export type RecoveryVars = {
  step: 1 | 2 | 3;
  storeName: string;
  items: { title: string; qty: number }[];
  totalFormatted: string;
  recoverUrl: string;
  unsubscribeUrl: string;
  discountCode?: string | null;
  discountText?: string | null; // e.g. "10% off"
  discountExpires?: string | null; // e.g. "3 Dec 2026"
};

export type RenderedMail = { subject: string; html: string; text: string };

const safeUrl = (u: string) => (/^https?:\/\//i.test(u) ? u : "#");

const COPY: Record<1 | 2 | 3, { subject: (s: string) => string; lead: string }> = {
  1: { subject: () => "You left something in your cart", lead: "Your cart is saved and ready whenever you are." },
  2: { subject: (s) => `Still thinking it over? Your ${s} cart is waiting`, lead: "Your items are still available, but stock can run out." },
  3: { subject: () => "Last chance to complete your order", lead: "This is our final reminder about the items in your cart." },
};

export function buildRecoveryEmail(v: RecoveryVars): RenderedMail {
  const copy = COPY[v.step];
  const store = singleLine(v.storeName) || "our store";
  const subject = singleLine(copy.subject(store));
  const items = v.items.slice(0, 8);
  const more = v.items.length - items.length;
  const textItems = items.map((i) => `- ${singleLine(i.title)} x ${i.qty}`).join("\n") + (more > 0 ? `\n- and ${more} more` : "");
  const code = v.discountCode ? singleLine(v.discountCode).replace(/[^A-Za-z0-9_-]/g, "") : "";
  const offer = code
    ? `Use code ${code}${v.discountText ? ` for ${singleLine(v.discountText)}` : ""}${v.discountExpires ? ` (valid until ${singleLine(v.discountExpires)}, single use)` : ""}.`
    : "";
  const text = [
    `${copy.lead}`,
    "",
    textItems,
    "",
    `Cart total: ${singleLine(v.totalFormatted)}`,
    offer,
    "",
    `Complete your order: ${safeUrl(v.recoverUrl)}`,
    "",
    `You are receiving this because you started a checkout at ${store}. Unsubscribe: ${safeUrl(v.unsubscribeUrl)}`,
  ]
    .filter((l, i, a) => !(l === "" && a[i - 1] === ""))
    .join("\n");

  const li = items.map((i) => `<li style="margin:0 0 4px">${escapeHtml(singleLine(i.title))} <span style="color:#6b7280">x ${i.qty}</span></li>`).join("");
  const html = `<!doctype html><html><body style="margin:0;background:#f4f5f7;font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#111827">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" style="max-width:520px;background:#ffffff;border-radius:12px;padding:32px" cellspacing="0" cellpadding="0"><tr><td>
<h1 style="font-size:20px;margin:0 0 12px">${escapeHtml(subject)}</h1>
<p style="margin:0 0 16px;font-size:15px;line-height:1.5">${escapeHtml(copy.lead)}</p>
<ul style="margin:0 0 16px;padding-left:18px;font-size:14px;line-height:1.5">${li}${more > 0 ? `<li style="color:#6b7280">and ${more} more</li>` : ""}</ul>
<p style="margin:0 0 16px;font-size:15px"><strong>Cart total: ${escapeHtml(singleLine(v.totalFormatted))}</strong></p>
${offer ? `<p style="margin:0 0 16px;padding:12px;border:1px dashed #9ca3af;border-radius:8px;font-size:14px">${escapeHtml(offer)}</p>` : ""}
<p style="margin:0 0 24px"><a href="${escapeHtml(safeUrl(v.recoverUrl))}" style="display:inline-block;background:#111827;color:#fff;text-decoration:none;padding:12px 22px;border-radius:8px;font-size:15px">Complete my order</a></p>
<p style="margin:0;font-size:12px;line-height:1.5;color:#6b7280">You are receiving this because you started a checkout at ${escapeHtml(store)}. <a href="${escapeHtml(safeUrl(v.unsubscribeUrl))}" style="color:#6b7280">Unsubscribe</a></p>
</td></tr></table></td></tr></table></body></html>`;
  return { subject, html, text };
}
