import test from "node:test";
import assert from "node:assert/strict";
import { allocateProportionally, computeTotals, freeShippingProgress, netLineAmounts, orderFxRate } from "./totals";
import { availableMethods, codCapInMarket, providerSupportsCurrency } from "./payment-support";

const lines = [
  { id: "a", unitPaise: 19999, qty: 2 }, // 39998
  { id: "b", unitPaise: 4950, qty: 3 }, // 14850
];

test("sum of lines + shipping + tax(excl) - discounts - gift card = total", () => {
  const t = computeTotals({
    lines,
    lineDiscounts: { a: 1000 },
    orderDiscountPaise: 500,
    shippingPaise: 7900,
    shippingDiscountPaise: 0,
    codFeePaise: 5000,
    taxPaise: 9000,
    pricesIncludeTax: false,
    giftCardBalancePaise: 2000,
  });
  assert.equal(t.subtotalPaise, 54848);
  assert.equal(t.discountPaise, 1500);
  const expected = 54848 + 7900 + 5000 + 9000 - 1500 - 2000;
  assert.equal(t.totalPaise, expected);
  assert.equal(t.giftCardPaise, 2000);
});

test("inclusive tax is not added on top", () => {
  const t = computeTotals({ lines, shippingPaise: 0, taxPaise: 8000, pricesIncludeTax: true });
  assert.equal(t.totalPaise, 54848);
  assert.equal(t.taxPaise, 8000);
  assert.equal(t.taxIncluded, true);
});

test("discounts are clamped: never negative totals", () => {
  const t = computeTotals({
    lines,
    lineDiscounts: { a: 999_999_999, zzz: 5 },
    orderDiscountPaise: 999_999_999,
    shippingPaise: 1000,
    shippingDiscountPaise: 5000,
    pricesIncludeTax: true,
    giftCardBalancePaise: 1_000_000,
  });
  assert.equal(t.goodsNetPaise, 0);
  assert.equal(t.shippingNetPaise, 0);
  assert.equal(t.totalPaise, 0);
  assert.equal(t.giftCardPaise, 0);
  assert.ok(Object.values(t).every((v) => typeof v === "boolean" || v >= 0));
});

test("gift card covers at most the payable amount", () => {
  const t = computeTotals({ lines: [{ id: "x", unitPaise: 1000, qty: 1 }], shippingPaise: 500, pricesIncludeTax: true, giftCardBalancePaise: 100_000 });
  assert.equal(t.giftCardPaise, 1500);
  assert.equal(t.totalPaise, 0);
});

test("garbage numbers (NaN, negative, fractional) are neutralised", () => {
  const t = computeTotals({
    lines: [{ id: "x", unitPaise: 1000.7, qty: 2 }],
    orderDiscountPaise: Number.NaN,
    shippingPaise: -50,
    codFeePaise: -1,
    pricesIncludeTax: true,
  });
  assert.equal(t.subtotalPaise, 2000);
  assert.equal(t.shippingPaise, 0);
  assert.equal(t.totalPaise, 2000);
});

test("allocateProportionally: sums exactly, largest remainder, never exceeds weights", () => {
  const a = allocateProportionally(100, [1000, 1000, 1000]);
  assert.equal(a.reduce((x, y) => x + y, 0), 100);
  assert.deepEqual(a, [34, 33, 33]);
  assert.deepEqual(allocateProportionally(100, [1, 1, 1]), [1, 1, 1]); // capped at the weights
  const b = allocateProportionally(10, [30, 0, 30]);
  assert.deepEqual(b, [5, 0, 5]);
  const c = allocateProportionally(1_000_000, [5, 5]);
  assert.deepEqual(c, [5, 5]); // capped at the weights
  assert.deepEqual(allocateProportionally(50, []), []);
  assert.deepEqual(allocateProportionally(0, [10, 10]), [0, 0]);
});

test("allocateProportionally handles very large amounts without float loss", () => {
  const big = 9_000_000_000_000;
  const a = allocateProportionally(big / 3, [big / 3, big / 3, big / 3]);
  assert.equal(a.reduce((x, y) => x + y, 0), big / 3);
});

test("netLineAmounts: order discount is spread after line discounts and net adds up", () => {
  const n = netLineAmounts(lines, { a: 3998 }, 1000);
  const gross = 54848;
  assert.equal(n.lineDiscountPaise, 3998);
  assert.equal(n.orderDiscountPaise, 1000);
  assert.equal(n.net.reduce((x, y) => x + y, 0), gross - 3998 - 1000);
  assert.ok(n.net.every((x) => x >= 0));
});

test("rounding: percentage-like discount split over odd amounts keeps paise", () => {
  const n = netLineAmounts([{ id: "a", unitPaise: 3333, qty: 1 }, { id: "b", unitPaise: 3333, qty: 1 }, { id: "c", unitPaise: 3334, qty: 1 }], {}, 1001);
  assert.equal(n.net.reduce((x, y) => x + y, 0), 10000 - 1001);
});

test("freeShippingProgress picks the cheapest threshold", () => {
  const p = freeShippingProgress([200000, 99900, 150000], 50000);
  assert.deepEqual(p, { thresholdPaise: 99900, remainingPaise: 49900, pct: 50, reached: false });
  assert.equal(freeShippingProgress([], 100), null);
  assert.equal(freeShippingProgress([1000], 1000)?.reached, true);
  assert.equal(freeShippingProgress([1000], 5000)?.pct, 100);
});

test("orderFxRate inverts market fx and ignores the primary market", () => {
  assert.equal(orderFxRate(0.012, false), 83.33333333);
  assert.equal(orderFxRate(null, false), null);
  assert.equal(orderFxRate(0.5, true), null);
  assert.equal(orderFxRate(0, false), null);
});

test("payment provider/currency support", () => {
  assert.equal(providerSupportsCurrency("cashfree", "USD"), false);
  assert.equal(providerSupportsCurrency("cashfree", "INR"), true);
  assert.equal(providerSupportsCurrency("razorpay", "USD"), true);
  assert.equal(providerSupportsCurrency("razorpay", "NOK"), false);
  assert.equal(providerSupportsCurrency("stripe", "NOK"), true);
  assert.equal(providerSupportsCurrency("stripe", "JPY"), false); // zero-decimal: unsupported online
  assert.equal(providerSupportsCurrency("cod", "JPY"), true);
  assert.equal(providerSupportsCurrency("mystery", "USD"), false);
});

test("availableMethods hides COD when the rate or cap forbids it and filters by currency", () => {
  const enabled = [{ id: "cod", label: "COD" }, { id: "cashfree", label: "CF" }, { id: "stripe", label: "S" }];
  const eur = availableMethods(enabled, { currency: "EUR", codAvailable: false, codWithinCap: true, shippingRequired: true });
  assert.deepEqual(eur.map((m) => m.id), ["stripe"]);
  const inr = availableMethods(enabled, { currency: "INR", codAvailable: true, codWithinCap: true, shippingRequired: true });
  assert.deepEqual(inr.map((m) => m.id), ["cod", "cashfree", "stripe"]);
  const over = availableMethods(enabled, { currency: "INR", codAvailable: true, codWithinCap: false, shippingRequired: true });
  assert.ok(!over.some((m) => m.id === "cod"));
});

test("codCapInMarket converts only for non-primary markets", () => {
  assert.equal(codCapInMarket(5_000_000, 0.012, false), 60000);
  assert.equal(codCapInMarket(5_000_000, 0.012, true), 5_000_000);
  assert.equal(codCapInMarket(5_000_000, null, false), 5_000_000);
});

test("engine contract: lineDiscounts already hold the whole discount (sum === orderDiscountPaise); passing both double-counts", () => {
  // discount engine output for a 10% code on 39998 + 14850: allocation per line, sum 5484
  const engine = { lineDiscounts: { a: 4000, b: 1484 }, orderDiscountPaise: 5484 };
  const right = computeTotals({ lines, lineDiscounts: engine.lineDiscounts, shippingPaise: 0, pricesIncludeTax: true });
  assert.equal(right.discountPaise, engine.orderDiscountPaise);
  assert.equal(right.goodsNetPaise, 39998 + 14850 - 5484);
  // the pricing pipeline must therefore NOT also pass orderDiscountPaise (it did once, discounting twice)
  const wrong = computeTotals({ lines, lineDiscounts: engine.lineDiscounts, orderDiscountPaise: engine.orderDiscountPaise, shippingPaise: 0, pricesIncludeTax: true });
  assert.notEqual(wrong.discountPaise, engine.orderDiscountPaise);
});
