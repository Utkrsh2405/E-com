// Pure template engine (no DB, no I/O): {{variable}} substitution with HTML escaping and an allow-list.

export const TEMPLATE_NAMES = [
  "order-confirmation",
  "order-shipped",
  "order-cancelled",
  "refund-issued",
  "abandoned-checkout",
  "welcome",
  "return-update",
  "gift-card",
  "review-request",
] as const;
export type TemplateName = (typeof TEMPLATE_NAMES)[number];

export const isTemplateName = (v: unknown): v is TemplateName => typeof v === "string" && (TEMPLATE_NAMES as readonly string[]).includes(v);

const COMMON = ["store_name", "store_email", "customer_name"] as const;

/** Allow-list of {{variables}} per template. Anything else is rejected on save and rendered empty. */
export const TEMPLATE_VARS: Record<TemplateName, readonly string[]> = {
  "order-confirmation": [...COMMON, "order_number", "order_total", "order_url", "item_count"],
  "order-shipped": [...COMMON, "order_number", "tracking_number", "tracking_url", "carrier"],
  "order-cancelled": [...COMMON, "order_number", "order_total"],
  "refund-issued": [...COMMON, "order_number", "refund_amount"],
  "abandoned-checkout": [...COMMON, "cart_url", "item_count", "cart_total"],
  welcome: [...COMMON, "shop_url"],
  "return-update": [...COMMON, "order_number", "return_status", "return_url"],
  "gift-card": [...COMMON, "gift_card_code", "gift_card_amount", "sender_name", "shop_url"],
  "review-request": [...COMMON, "order_number", "review_url", "product_name"],
};

export const TEMPLATE_LABELS: Record<TemplateName, string> = {
  "order-confirmation": "Order confirmation",
  "order-shipped": "Order shipped",
  "order-cancelled": "Order cancelled",
  "refund-issued": "Refund issued",
  "abandoned-checkout": "Abandoned checkout",
  welcome: "Welcome",
  "return-update": "Return update",
  "gift-card": "Gift card",
  "review-request": "Review request",
};

export type TemplateDef = { enabled: boolean; subject: string; body: string };

export const DEFAULT_TEMPLATES: Record<TemplateName, TemplateDef> = {
  "order-confirmation": { enabled: true, subject: "Order {{order_number}} confirmed", body: "Hi {{customer_name}},\n\nThanks for your order! We received order {{order_number}} ({{item_count}} items, total {{order_total}}).\n\nView your order: {{order_url}}\n\n{{store_name}}" },
  "order-shipped": { enabled: true, subject: "Your order {{order_number}} is on its way", body: "Hi {{customer_name}},\n\nGood news: order {{order_number}} has shipped with {{carrier}}.\nTracking number: {{tracking_number}}\nTrack it here: {{tracking_url}}\n\n{{store_name}}" },
  "order-cancelled": { enabled: true, subject: "Order {{order_number}} was cancelled", body: "Hi {{customer_name}},\n\nOrder {{order_number}} ({{order_total}}) has been cancelled. If you did not ask for this, reply to this email at {{store_email}}.\n\n{{store_name}}" },
  "refund-issued": { enabled: true, subject: "Refund of {{refund_amount}} issued for order {{order_number}}", body: "Hi {{customer_name}},\n\nWe have refunded {{refund_amount}} for order {{order_number}}. It can take 5-7 business days to show on your statement.\n\n{{store_name}}" },
  "abandoned-checkout": { enabled: false, subject: "You left something behind", body: "Hi {{customer_name}},\n\nYour cart ({{item_count}} items, {{cart_total}}) is waiting for you.\nComplete your purchase: {{cart_url}}\n\n{{store_name}}" },
  welcome: { enabled: true, subject: "Welcome to {{store_name}}", body: "Hi {{customer_name}},\n\nThanks for joining {{store_name}}. Start shopping: {{shop_url}}\n\nNeed help? Write to {{store_email}}." },
  "return-update": { enabled: true, subject: "Update on your return for order {{order_number}}", body: "Hi {{customer_name}},\n\nYour return for order {{order_number}} is now: {{return_status}}.\nDetails: {{return_url}}\n\n{{store_name}}" },
  "gift-card": { enabled: true, subject: "{{sender_name}} sent you a {{store_name}} gift card", body: "Hi {{customer_name}},\n\nYou received a gift card worth {{gift_card_amount}}.\nCode: {{gift_card_code}}\nRedeem at {{shop_url}}\n\n{{store_name}}" },
  "review-request": { enabled: false, subject: "How was {{product_name}}?", body: "Hi {{customer_name}},\n\nWe hope you are enjoying {{product_name}} from order {{order_number}}. Would you leave a quick review?\n{{review_url}}\n\n{{store_name}}" },
};

export const SAMPLE_VARS: Record<string, string> = {
  store_name: "Acme Store",
  store_email: "help@acme.example",
  customer_name: "Asha Rao",
  order_number: "#1042",
  order_total: "INR 2,499.00",
  order_url: "https://acme.example/account/orders/1042",
  item_count: "3",
  tracking_number: "AWB123456789",
  tracking_url: "https://acme.example/track/AWB123456789",
  carrier: "Delhivery",
  refund_amount: "INR 999.00",
  cart_url: "https://acme.example/cart",
  cart_total: "INR 1,799.00",
  shop_url: "https://acme.example",
  return_status: "Approved",
  return_url: "https://acme.example/account/returns/1",
  gift_card_code: "GIFT-ABCD-1234",
  gift_card_amount: "INR 1,000.00",
  sender_name: "Rohan",
  review_url: "https://acme.example/review/1042",
  product_name: "Cotton T-Shirt",
};

const TOKEN_RE = /\{\{\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*\}\}/g;

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);
}

/** Strip control characters (incl. CR/LF handled separately by callers) so values cannot smuggle headers. */
const clean = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "");

/** Variables that carry URLs are dropped unless https:// (blocks javascript:/data: in links). */
const isUrlVar = (k: string) => k.endsWith("_url");
function safeValue(key: string, v: string | undefined): string {
  const s = clean(String(v ?? ""));
  if (isUrlVar(key) && s && !/^https?:\/\/[^\s<>"']+$/i.test(s)) return "";
  return s;
}

/** Tokens used in `tpl` that are not in `allowed`. */
export function findUnknownTokens(tpl: string, allowed: readonly string[]): string[] {
  const out = new Set<string>();
  for (const m of tpl.matchAll(TOKEN_RE)) if (!allowed.includes(m[1])) out.add(m[1]);
  return [...out];
}

/** Single pass substitution (values are never re-scanned, so a value containing {{x}} stays literal). */
export function substitute(tpl: string, vars: Record<string, string | number | undefined>, allowed: readonly string[], escape: boolean): string {
  return tpl.replace(TOKEN_RE, (_m, key: string) => {
    if (!allowed.includes(key)) return ""; // unknown token: never leak, render empty
    const v = safeValue(key, vars[key] === undefined ? undefined : String(vars[key]));
    return escape ? escapeHtml(v) : v;
  });
}

/** Wraps already-escaped inline text into paragraphs (blank-line separated) with <br> for single newlines. */
function toHtmlBody(escaped: string): string {
  return escaped
    .split(/\n{2,}/)
    .map((p) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.55">${p.replace(/\n/g, "<br>")}</p>`)
    .join("");
}

/** Links in already-escaped text: only https URLs that came from the escaped string are made clickable. */
function linkify(escaped: string): string {
  return escaped.replace(/https?:\/\/[^\s<>&]+(?:&amp;[^\s<>&]+)*/g, (u) => `<a href="${u}" style="color:#4f46e5">${u}</a>`);
}

export function wrapHtml(storeName: string, bodyHtml: string): string {
  return `<!doctype html><html><body style="margin:0;background:#f4f5f7;font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#111827">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" style="max-width:520px;background:#ffffff;border-radius:12px;padding:32px" cellspacing="0" cellpadding="0"><tr><td>
<div style="font-size:13px;font-weight:600;color:#6b7280;margin:0 0 18px">${escapeHtml(storeName)}</div>${bodyHtml}
</td></tr></table></td></tr></table></body></html>`;
}

export type Rendered = { subject: string; html: string; text: string };

/** Pure render of a template definition. Never throws; unknown tokens become empty. */
export function renderDef(name: TemplateName, def: Pick<TemplateDef, "subject" | "body">, vars: Record<string, string | number | undefined>): Rendered {
  const allowed = TEMPLATE_VARS[name];
  const subject = substitute(def.subject, vars, allowed, false).replace(/[\r\n]+/g, " ").trim().slice(0, 200);
  const text = substitute(def.body, vars, allowed, false);
  const html = wrapHtml(String(vars.store_name ?? ""), toHtmlBody(linkify(substitute(def.body, vars, allowed, true))));
  return { subject, html, text };
}

/** Validation used when saving a template. Returns human-readable errors. */
export function validateTemplate(name: TemplateName, def: { subject: string; body: string }): string[] {
  const errs: string[] = [];
  if (!def.subject.trim()) errs.push("Subject is required.");
  if (def.subject.length > 200) errs.push("Subject is too long (max 200).");
  if (!def.body.trim()) errs.push("Body is required.");
  if (def.body.length > 8000) errs.push("Body is too long (max 8000).");
  const unknown = [...findUnknownTokens(def.subject, TEMPLATE_VARS[name]), ...findUnknownTokens(def.body, TEMPLATE_VARS[name])];
  if (unknown.length) errs.push(`Unknown variable(s): ${[...new Set(unknown)].map((u) => `{{${u}}}`).join(", ")}`);
  return errs;
}
