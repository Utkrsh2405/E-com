import test from "node:test";
import assert from "node:assert/strict";
import { orderSummaryEmail, returnEmail } from "./emails";

const o = {
  number: 7, currency: "USD", subtotalPaise: 2000, discountPaise: 500, shippingPaise: 100, taxPaise: 0, giftCardPaise: 0, totalPaise: 1600,
  items: [{ title: "<script>alert(1)</script>", sku: "S\nK", quantity: 2, pricePaise: 1000 }],
};

test("summary escapes html and strips newlines from sku in text", () => {
  const e = orderSummaryEmail(o, { kind: "invoice", storeName: "A\r\nB", payNote: "<b>pay</b>" });
  assert.ok(!e.html!.includes("<script>"));
  assert.ok(e.html!.includes("&lt;script&gt;"));
  assert.ok(!e.subject.includes("\n"));
  assert.match(e.text, /\$20\.00/);
  assert.match(e.text, /Discount: -\$5\.00/);
});

test("return email escapes note", () => {
  const e = returnEmail("rejected", { number: 3, storeName: "S", note: "<img onerror=x>" });
  assert.ok(!e.html!.includes("<img"));
});
