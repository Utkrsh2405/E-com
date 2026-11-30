import test from "node:test";
import assert from "node:assert/strict";
import { PRINT_CSP, renderPrintDocument, type PrintOrder } from "./print";

const store = { name: "<b>Shop</b>", address: ["1 <Main> St"], gstin: "22AAAAA0000A1Z5", email: "", phone: "" };
const order: PrintOrder = {
  number: 5, createdAt: new Date("2026-01-02T00:00:00Z"), currency: "INR", status: "PAID", paymentMethod: "cod",
  subtotalPaise: 10000, discountPaise: 1000, discountCodes: ["<X>"], shippingPaise: 500, taxPaise: 0, giftCardPaise: 0, totalPaise: 9500, shippingRateName: "Std",
  customerNote: "<img src=x onerror=alert(1)>",
  items: [{ title: "\"><script>alert(1)</script>", sku: "A&B", quantity: 2, pricePaise: 5000 }],
  customLines: [], customer: { name: "<n>", email: "a@b.c" },
  address: { name: "<svg onload=1>", line1: "x", city: "c", country: "IN" },
};

test("every dynamic field is escaped in invoices and slips", () => {
  for (const kind of ["invoice", "slip"] as const) {
    const html = renderPrintDocument([order], kind, store);
    assert.ok(!html.includes("<script>alert"), kind);
    assert.ok(!html.includes("<svg onload"), kind);
    assert.ok(!html.includes("<img src=x"), kind);
    assert.ok(!html.includes("<b>Shop"), kind);
    assert.ok(html.includes("&lt;b&gt;Shop&lt;/b&gt;"), kind);
  }
});

test("invoice shows currency-correct money; slip hides prices", () => {
  const inv = renderPrintDocument([order], "invoice", store);
  assert.match(inv, /95\.00/);
  const slip = renderPrintDocument([order], "slip", store);
  assert.doesNotMatch(slip, /95\.00/);
});

test("CSP forbids external resources", () => {
  assert.match(PRINT_CSP, /default-src 'none'/);
  assert.match(PRINT_CSP, /script-src 'sha256-/);
});
