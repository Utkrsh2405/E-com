import { createHash } from "node:crypto";
import { escapeHtml as esc } from "@/lib/mail/templates";
import { formatMoney } from "@/lib/markets/pricing";
import type { StoreProfile } from "./store-profile";

// Printable invoice / packing slip HTML. EVERY dynamic value goes through esc(). Served with a strict CSP
// (no external loads; one hashed inline script for the Print button).

export type PrintOrder = {
  number: number;
  createdAt: Date;
  currency: string;
  status: string;
  paymentMethod: string | null;
  subtotalPaise: number;
  discountPaise: number;
  discountCodes: string[];
  shippingPaise: number;
  taxPaise: number;
  giftCardPaise: number;
  totalPaise: number;
  shippingRateName: string | null;
  customerNote: string | null;
  items: { title: string; sku: string; quantity: number; pricePaise: number }[];
  customLines: { title: string; quantity: number; unitPaise: number }[];
  customer: { name: string | null; email: string } | null;
  address: Record<string, unknown> | null;
};

const PRINT_SCRIPT = "document.addEventListener('DOMContentLoaded',function(){var b=document.getElementById('p');if(b)b.onclick=function(){window.print()}})";
export const PRINT_CSP = `default-src 'none'; style-src 'unsafe-inline'; script-src 'sha256-${createHash("sha256").update(PRINT_SCRIPT).digest("base64")}'; base-uri 'none'; form-action 'none'`;

const s = (v: unknown) => (typeof v === "string" ? v : "");

function addressBlock(a: Record<string, unknown> | null): string {
  if (!a) return "<p class=\"muted\">No shipping address</p>";
  const lines = [s(a.name), s(a.line1), s(a.line2), [s(a.city), s(a.state), s(a.postalCode)].filter(Boolean).join(", "), s(a.country), s(a.phone) ? `Phone: ${s(a.phone)}` : ""].filter(Boolean);
  return lines.map((l) => `<div>${esc(l)}</div>`).join("");
}

function page(o: PrintOrder, kind: "invoice" | "slip", store: StoreProfile): string {
  const m = (n: number) => esc(formatMoney(n, o.currency));
  const rows = [
    ...o.items.map((i) => ({ t: i.title, sku: i.sku, q: i.quantity, u: i.pricePaise })),
    ...o.customLines.map((i) => ({ t: i.title, sku: "CUSTOM", q: i.quantity, u: i.unitPaise })),
  ];
  const head = `<header><div><h1>${esc(store.name)}</h1>${store.address.map((l) => `<div class="muted">${esc(l)}</div>`).join("")}${store.gstin ? `<div class="muted">GSTIN: ${esc(store.gstin)}</div>` : ""}${store.email ? `<div class="muted">${esc(store.email)}</div>` : ""}${store.phone ? `<div class="muted">${esc(store.phone)}</div>` : ""}</div>
<div class="r"><h2>${kind === "invoice" ? "Invoice" : "Packing slip"} #${o.number}</h2><div class="muted">${esc(o.createdAt.toISOString().slice(0, 10))}</div><div class="muted">Status: ${esc(o.status)}</div>${o.paymentMethod ? `<div class="muted">Payment: ${esc(o.paymentMethod)}</div>` : ""}</div></header>`;
  const parties = `<section class="cols"><div><h3>${kind === "invoice" ? "Bill / ship to" : "Ship to"}</h3>${addressBlock(o.address)}${o.customer ? `<div class="muted">${esc(o.customer.email)}</div>` : ""}</div>${o.shippingRateName ? `<div><h3>Shipping method</h3><div>${esc(o.shippingRateName)}</div></div>` : ""}</section>`;
  const table =
    kind === "invoice"
      ? `<table><thead><tr><th>Item</th><th>SKU</th><th class="r">Qty</th><th class="r">Unit</th><th class="r">Amount</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${esc(r.t)}</td><td>${esc(r.sku)}</td><td class="r">${r.q}</td><td class="r">${m(r.u)}</td><td class="r">${m(r.u * r.q)}</td></tr>`).join("")}</tbody></table>
<table class="totals"><tbody><tr><td>Subtotal</td><td class="r">${m(o.subtotalPaise)}</td></tr>${o.discountPaise > 0 ? `<tr><td>Discount${o.discountCodes.length ? ` (${esc(o.discountCodes.join(", "))})` : ""}</td><td class="r">-${m(o.discountPaise)}</td></tr>` : ""}<tr><td>Shipping</td><td class="r">${m(o.shippingPaise)}</td></tr><tr><td>Tax</td><td class="r">${m(o.taxPaise)}</td></tr>${o.giftCardPaise > 0 ? `<tr><td>Gift card</td><td class="r">-${m(o.giftCardPaise)}</td></tr>` : ""}<tr class="grand"><td>Total</td><td class="r">${m(o.totalPaise)}</td></tr></tbody></table>`
      : `<table><thead><tr><th>Item</th><th>SKU</th><th class="r">Qty</th><th class="chk">Packed</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${esc(r.t)}</td><td>${esc(r.sku)}</td><td class="r">${r.q}</td><td class="chk">&#9633;</td></tr>`).join("")}</tbody></table>${o.customerNote ? `<p><strong>Customer note:</strong> ${esc(o.customerNote)}</p>` : ""}`;
  return `<section class="sheet">${head}${parties}${table}</section>`;
}

export function renderPrintDocument(orders: PrintOrder[], kind: "invoice" | "slip", store: StoreProfile): string {
  const title = kind === "invoice" ? "Invoices" : "Packing slips";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)}</title>
<style>
body{font:14px/1.45 -apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#111;margin:0;background:#f3f4f6}
.bar{position:sticky;top:0;background:#fff;border-bottom:1px solid #ddd;padding:10px 16px;display:flex;gap:12px;align-items:center}
.bar button{font:inherit;padding:6px 14px;border:1px solid #111;background:#111;color:#fff;border-radius:6px;cursor:pointer}
.sheet{background:#fff;max-width:800px;margin:16px auto;padding:32px;page-break-after:always;box-shadow:0 1px 3px rgba(0,0,0,.1)}
header{display:flex;justify-content:space-between;gap:24px;margin-bottom:20px}h1{font-size:20px;margin:0 0 4px}h2{font-size:18px;margin:0 0 4px}h3{font-size:12px;text-transform:uppercase;letter-spacing:.05em;color:#555;margin:0 0 4px}
.muted{color:#555}.r{text-align:right}.cols{display:flex;gap:40px;margin-bottom:20px}
table{width:100%;border-collapse:collapse;margin-bottom:16px}th,td{padding:8px;border-bottom:1px solid #e5e7eb;text-align:left;vertical-align:top}th{font-size:12px;text-transform:uppercase;color:#555}th.r,td.r{text-align:right}.chk{text-align:center;width:70px}
.totals{width:50%;margin-left:auto}.grand td{font-weight:700;border-top:2px solid #111}
@media print{body{background:#fff}.bar{display:none}.sheet{box-shadow:none;margin:0;max-width:none}}
</style></head><body><div class="bar"><button id="p" type="button">Print</button><span class="muted">${orders.length} ${esc(title.toLowerCase())}. Tip: choose "Save as PDF" in the print dialog.</span></div>${orders.map((o) => page(o, kind, store)).join("")}<script>${PRINT_SCRIPT}</script></body></html>`;
}
