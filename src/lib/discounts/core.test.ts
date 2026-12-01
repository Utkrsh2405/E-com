import test from "node:test";
import assert from "node:assert/strict";
import { allocate, canCombine, evaluateRules } from "./core";
import type { DiscountRule, EvalInput, EvalLine } from "./types";

let seq = 0;
const rule = (o: Partial<DiscountRule> = {}): DiscountRule => ({
  id: `d${++seq}`, title: "T", method: "CODE", code: "SAVE", type: "PERCENTAGE", valueBp: 1000, scope: "ALL",
  productIds: [], collectionIds: [], minSubtotalPaise: null, minQuantity: null, maxDiscountPaise: null,
  usageLimit: null, perCustomerLimit: null, usedCount: 0, customerEmails: [], customerTags: [], countries: [],
  firstOrderOnly: false, combinesWithOrder: false, combinesWithProduct: false, combinesWithShip: true,
  config: null, startsAt: null, endsAt: null, isActive: true, ...o,
});
const line = (variantId: string, unitPaise: number, quantity = 1, productId = `p-${variantId}`, collectionIds: string[] = []): EvalLine =>
  ({ variantId, productId, collectionIds, unitPaise, quantity });
const input = (lines: EvalLine[], codes: string[] = ["SAVE"], o: Partial<EvalInput> = {}): EvalInput => ({
  lines, subtotalPaise: lines.reduce((s, l) => s + l.unitPaise * l.quantity, 0), shippingPaise: 5000, codes, ...o,
});
const sum = (r: Record<string, number>) => Object.values(r).reduce((a, b) => a + b, 0);

test("allocate sums exactly and never exceeds weights", () => {
  for (const [t, w] of [[10, [10, 10, 10]], [100, [1, 1, 1]], [7, [3, 3, 3]], [1, [5, 5]], [999999999, [333333333, 333333334, 333333333]], [0, [1]]] as [number, number[]][]) {
    const out = allocate(t, w);
    assert.equal(out.reduce((a, b) => a + b, 0), Math.min(t, w.reduce((a, b) => a + b, 0)));
    out.forEach((v, i) => assert.ok(v <= w[i] && v >= 0));
  }
  assert.deepEqual(allocate(10, [10, 10, 10]), [4, 3, 3]);
  assert.deepEqual(allocate(10, [0, 0]), [0, 0]);
});

test("percentage on order: rounding and exact line allocation", () => {
  const r = evaluateRules([rule()], input([line("a", 3333), line("b", 3333), line("c", 3334)]));
  assert.equal(r.orderDiscountPaise, 1000);
  assert.equal(sum(r.lineDiscounts), 1000);
  assert.equal(r.applied[0].target, "order");
});

test("percentage cap and fixed never exceed subtotal", () => {
  const capped = evaluateRules([rule({ valueBp: 5000, maxDiscountPaise: 700 })], input([line("a", 10000)]));
  assert.equal(capped.orderDiscountPaise, 700);
  const fixed = evaluateRules([rule({ type: "FIXED_AMOUNT", valueBp: 99999 })], input([line("a", 2500)]));
  assert.equal(fixed.orderDiscountPaise, 2500);
  assert.ok(Object.values(fixed.lineDiscounts).every((v) => v >= 0));
});

test("invalid / unknown / inactive / expired codes are rejected with reasons", () => {
  const now = new Date("2026-06-01T00:00:00Z");
  const r = evaluateRules(
    [rule({ code: "OLD", endsAt: new Date("2026-01-01") }), rule({ code: "OFF", isActive: false }), rule({ code: "LATER", startsAt: new Date("2027-01-01") })],
    input([line("a", 1000)], ["old", "off", "later", "nope"], { now }),
  );
  assert.equal(r.applied.length, 0);
  assert.equal(r.rejected.length, 4);
  assert.match(r.rejected.find((x) => x.code === "NOPE")!.reason, /Invalid/);
  assert.match(r.rejected.find((x) => x.code === "OLD")!.reason, /expired/);
});

test("min subtotal/quantity use eligible lines only", () => {
  const rr = rule({ scope: "PRODUCTS", productIds: ["p-a"], minSubtotalPaise: 5000 });
  assert.equal(evaluateRules([rr], input([line("a", 3000), line("b", 9000)])).applied.length, 0);
  assert.equal(evaluateRules([rr], input([line("a", 6000), line("b", 100)])).orderDiscountPaise, 600);
  const q = rule({ minQuantity: 3 });
  assert.equal(evaluateRules([q], input([line("a", 100, 2)])).applied.length, 0);
  assert.equal(evaluateRules([q], input([line("a", 100, 3)])).applied.length, 1);
});

test("collection scope targets lines and only discounts matching items", () => {
  const r = evaluateRules([rule({ scope: "COLLECTIONS", collectionIds: ["c1"] })], input([line("a", 1000, 1, "pa", ["c1"]), line("b", 1000, 1, "pb", ["c2"])]));
  assert.equal(r.orderDiscountPaise, 100);
  assert.deepEqual(Object.keys(r.lineDiscounts), ["a"]);
  assert.equal(r.applied[0].target, "lines");
});

test("buy 2 get 1 free discounts cheapest units, repeated per group", () => {
  const b = rule({ type: "BUY_X_GET_Y", scope: "ALL", config: { buyQty: 2, getQty: 1, getPercentBp: 10000 } });
  const r = evaluateRules([b], input([line("a", 1000, 2), line("b", 400, 1)]));
  assert.equal(r.orderDiscountPaise, 400);
  const r2 = evaluateRules([b], input([line("a", 1000, 3), line("b", 400, 3)]));
  assert.equal(r2.orderDiscountPaise, 800); // 6 units -> 2 free, both the 400 ones
  const half = rule({ type: "BUY_X_GET_Y", config: { buyQty: 1, getQty: 1, getPercentBp: 5000 } });
  assert.equal(evaluateRules([half], input([line("a", 1001, 2)])).orderDiscountPaise, 501);
  assert.equal(evaluateRules([b], input([line("a", 1000, 2)])).applied.length, 0); // not enough units
});

test("tiered percentage picks highest reached tier", () => {
  const t = rule({ valueBp: 0, config: { tiers: [{ minSubtotalPaise: 10000, valueBp: 500 }, { minSubtotalPaise: 50000, valueBp: 1500 }] } });
  assert.equal(evaluateRules([t], input([line("a", 9000)])).applied.length, 0);
  assert.equal(evaluateRules([t], input([line("a", 20000)])).orderDiscountPaise, 1000);
  assert.equal(evaluateRules([t], input([line("a", 60000)])).orderDiscountPaise, 9000);
});

test("free shipping, cap, and no double dip on shipping", () => {
  const f = rule({ type: "FREE_SHIPPING", valueBp: 0 });
  const r = evaluateRules([f], input([line("a", 1000)]));
  assert.equal(r.shippingDiscountPaise, 5000);
  assert.equal(r.orderDiscountPaise, 0);
  const capped = evaluateRules([rule({ type: "FREE_SHIPPING", maxDiscountPaise: 3000 })], input([line("a", 1000)]));
  assert.equal(capped.shippingDiscountPaise, 3000);
  const none = evaluateRules([f], input([line("a", 1000)], ["SAVE"], { shippingPaise: 0 }));
  assert.equal(none.applied.length, 0);
});

test("stacking: non-combinable picks the single best deterministically", () => {
  const a = rule({ code: "A", valueBp: 1000, combinesWithShip: false });
  const b = rule({ code: "B", valueBp: 2000, combinesWithShip: false });
  const r = evaluateRules([a, b], input([line("x", 10000)], ["A", "B"]));
  assert.equal(r.applied.length, 1);
  assert.equal(r.applied[0].code, "B");
  assert.equal(r.rejected[0].code, "A");
  assert.match(r.rejected[0].reason, /combined/);
});

test("stacking: product + order discounts combine sequentially without double dipping", () => {
  const prod = rule({ code: "P", scope: "PRODUCTS", productIds: ["p-a"], valueBp: 5000, combinesWithOrder: true });
  const ord = rule({ code: "O", valueBp: 1000, combinesWithProduct: true });
  assert.ok(canCombine(prod, ord));
  const r = evaluateRules([prod, ord], input([line("a", 10000), line("b", 10000)], ["P", "O"]));
  // product: 5000 off a (a -> 5000). order 10% of remaining 15000 = 1500
  assert.equal(r.orderDiscountPaise, 6500);
  assert.equal(sum(r.lineDiscounts), 6500);
  assert.ok(r.lineDiscounts["a"] <= 10000 && r.lineDiscounts["b"] <= 10000);
});

test("stacking: one-sided combine flag is not enough; shipping combines by default", () => {
  const p = rule({ code: "P", scope: "PRODUCTS", productIds: ["p-a"], combinesWithOrder: true });
  const o = rule({ code: "O", combinesWithProduct: false });
  assert.ok(!canCombine(p, o));
  const pct = rule({ code: "X" });
  const ship = rule({ code: "S", type: "FREE_SHIPPING", combinesWithOrder: true });
  const r = evaluateRules([pct, ship], input([line("a", 10000)], ["X", "S"]));
  assert.equal(r.applied.length, 2);
});

test("automatic discounts apply without a code and combine per rules", () => {
  const auto = rule({ method: "AUTOMATIC", code: null, valueBp: 500 });
  const r = evaluateRules([auto], input([line("a", 10000)], []));
  assert.equal(r.orderDiscountPaise, 500);
  assert.equal(r.rejected.length, 0);
});

test("customer eligibility, country, first order, per-customer limit, usage limit", () => {
  const base = { customerEmail: "A@x.com", customerTags: ["vip"], country: "IN", isFirstOrder: true };
  const run = (o: Partial<DiscountRule>, extra: Partial<EvalInput> = {}, used = 0) =>
    evaluateRules([rule({ id: "dx", ...o })], input([line("a", 1000)], ["SAVE"], { ...base, ...extra }), { customerUsage: { dx: used } }).applied.length;
  assert.equal(run({ customerEmails: ["a@x.com"] }), 1);
  assert.equal(run({ customerEmails: ["b@x.com"] }), 0);
  assert.equal(run({ customerTags: ["VIP"] }), 1);
  assert.equal(run({ customerTags: ["gold"] }), 0);
  assert.equal(run({ countries: ["US"] }), 0);
  assert.equal(run({ countries: ["IN"] }), 1);
  assert.equal(run({ firstOrderOnly: true }), 1);
  assert.equal(run({ firstOrderOnly: true }, { isFirstOrder: false }), 0);
  assert.equal(run({ usageLimit: 5, usedCount: 5 }), 0);
  assert.equal(run({ perCustomerLimit: 1 }, {}, 1), 0);
  assert.equal(run({ perCustomerLimit: 1 }, {}, 0), 1);
});

test("percentage clamps to 100% and never negative; empty cart is safe", () => {
  const r = evaluateRules([rule({ valueBp: 50000 })], input([line("a", 1234)]));
  assert.equal(r.orderDiscountPaise, 1234);
  assert.equal(evaluateRules([rule()], input([])).applied.length, 0);
});

test("fixed per-item on products multiplies by quantity, capped by base", () => {
  const r = evaluateRules([rule({ type: "FIXED_AMOUNT", valueBp: 300, scope: "PRODUCTS", productIds: ["p-a"], config: { perItem: true } })], input([line("a", 1000, 4)]));
  assert.equal(r.orderDiscountPaise, 1200);
});
