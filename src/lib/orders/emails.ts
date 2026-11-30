import { escapeHtml, singleLine, type MailMessage } from "@/lib/mail/templates";
import { formatMoney } from "@/lib/markets/pricing";

export type SummaryOrder = {
  number: number;
  currency: string;
  subtotalPaise: number;
  discountPaise: number;
  shippingPaise: number;
  taxPaise: number;
  giftCardPaise: number;
  totalPaise: number;
  items: { title: string; sku: string; quantity: number; pricePaise: number }[];
};

export type SummaryKind = "confirmation" | "invoice";

const COPY: Record<SummaryKind, { subject: (n: number) => string; lead: string }> = {
  confirmation: { subject: (n) => `Order #${n} confirmation`, lead: "Thanks for your order. Here is your order summary." },
  invoice: { subject: (n) => `Invoice for order #${n}`, lead: "Here is the invoice for your order. Reply to this email if anything looks wrong." },
};

/** Pure order summary email. Every interpolated value is escaped; money is currency-correct. */
export function orderSummaryEmail(
  o: SummaryOrder,
  opts: { kind: SummaryKind; storeName: string; payNote?: string },
): Omit<MailMessage, "to"> {
  const m = (n: number) => formatMoney(n, o.currency);
  const copy = COPY[opts.kind];
  const store = singleLine(opts.storeName) || "Store";
  const rows: [string, number][] = [["Subtotal", o.subtotalPaise]];
  if (o.discountPaise > 0) rows.push(["Discount", -o.discountPaise]);
  if (o.giftCardPaise > 0) rows.push(["Gift card", -o.giftCardPaise]);
  rows.push(["Shipping", o.shippingPaise], ["Tax", o.taxPaise], ["Total", o.totalPaise]);
  const text = [
    `${store} - order #${o.number}`,
    "",
    copy.lead,
    "",
    ...o.items.map((i) => `${i.quantity} x ${singleLine(i.title)} (${singleLine(i.sku)})  ${m(i.pricePaise * i.quantity)}`),
    "",
    ...rows.map(([l, v]) => `${l}: ${m(v)}`),
    ...(opts.payNote ? ["", singleLine(opts.payNote)] : []),
  ].join("\n");
  const tr = (a: string, b: string, bold = false) =>
    `<tr><td style="padding:4px 0;${bold ? "font-weight:700" : ""}">${escapeHtml(a)}</td><td align="right" style="padding:4px 0;${bold ? "font-weight:700" : ""}">${escapeHtml(b)}</td></tr>`;
  const html = `<!doctype html><html><body style="font-family:-apple-system,Segoe UI,Arial,sans-serif;color:#111827;background:#f4f5f7;margin:0;padding:24px">
<div style="max-width:520px;margin:auto;background:#fff;border-radius:12px;padding:28px">
<h1 style="font-size:18px;margin:0 0 4px">${escapeHtml(store)}</h1>
<p style="margin:0 0 16px;color:#6b7280;font-size:13px">Order #${o.number}</p>
<p style="font-size:14px;line-height:1.5">${escapeHtml(copy.lead)}</p>
<table width="100%" style="font-size:14px;border-collapse:collapse">${o.items.map((i) => tr(`${i.quantity} x ${i.title}`, m(i.pricePaise * i.quantity))).join("")}
<tr><td colspan="2"><hr style="border:0;border-top:1px solid #e5e7eb"></td></tr>${rows.map(([l, v], idx) => tr(l, m(v), idx === rows.length - 1)).join("")}</table>
${opts.payNote ? `<p style="font-size:13px;color:#374151;margin-top:16px">${escapeHtml(opts.payNote)}</p>` : ""}
</div></body></html>`;
  return { subject: singleLine(copy.subject(o.number)), text, html };
}

export type ReturnEmailKind = "requested" | "approved" | "rejected" | "received" | "refunded";

export function returnEmail(kind: ReturnEmailKind, o: { number: number; storeName: string; note?: string | null; amount?: string }): Omit<MailMessage, "to"> {
  const lead: Record<ReturnEmailKind, string> = {
    requested: "We received your return request and will review it shortly.",
    approved: "Your return request was approved. We will share shipping instructions if needed.",
    rejected: "Unfortunately your return request could not be approved.",
    received: "We received your returned items and are processing them.",
    refunded: `Your refund${o.amount ? ` of ${o.amount}` : ""} has been issued. It may take a few days to appear.`,
  };
  const store = singleLine(o.storeName) || "Store";
  const note = o.note ? singleLine(o.note).slice(0, 400) : "";
  const text = `${store}\n\nReturn for order #${o.number}\n\n${lead[kind]}${note ? `\n\nNote from our team: ${note}` : ""}`;
  const html = `<!doctype html><html><body style="font-family:-apple-system,Segoe UI,Arial,sans-serif;color:#111827;padding:24px"><div style="max-width:520px;margin:auto"><h1 style="font-size:18px">${escapeHtml(store)}</h1><p style="color:#6b7280;font-size:13px">Return for order #${o.number}</p><p style="font-size:14px;line-height:1.5">${escapeHtml(lead[kind])}</p>${note ? `<p style="font-size:14px"><strong>Note from our team:</strong> ${escapeHtml(note)}</p>` : ""}</div></body></html>`;
  return { subject: `Update on your return for order #${o.number}`, text, html };
}
