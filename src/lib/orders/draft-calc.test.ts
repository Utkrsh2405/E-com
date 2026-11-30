import test from "node:test";
import assert from "node:assert/strict";
import { assembleDraftTotals, draftInputSchema, manualDiscountPaise, overrideProblems } from "./draft-calc";

test("manual discount percent/fixed clamp", () => {
  assert.equal(manualDiscountPaise({ type: "percent", value: 1000 }, 25_000), 2500);
  assert.equal(manualDiscountPaise({ type: "percent", value: 99_999 }, 1000), 1000);
  assert.equal(manualDiscountPaise({ type: "fixed", value: 5000 }, 3000), 3000);
  assert.equal(manualDiscountPaise(null, 3000), 0);
  assert.equal(manualDiscountPaise({ type: "fixed", value: 10 }, 0), 0);
});

test("totals: tax-exclusive adds tax, inclusive does not; discount never goes negative", () => {
  const lines = [{ id: "a", unitPaise: 10_000, qty: 2 }, { id: "c", unitPaise: 500, qty: 1 }];
  const ex = assembleDraftTotals({ lines, orderDiscountPaise: 2050, shippingPaise: 4000, taxPaise: 1800, pricesIncludeTax: false });
  assert.equal(ex.subtotalPaise, 20_500);
  assert.equal(ex.discountPaise, 2050);
  assert.equal(ex.totalPaise, 20_500 - 2050 + 4000 + 1800);
  const inc = assembleDraftTotals({ lines, orderDiscountPaise: 2050, shippingPaise: 4000, taxPaise: 1800, pricesIncludeTax: true });
  assert.equal(inc.totalPaise, 20_500 - 2050 + 4000);
  const over = assembleDraftTotals({ lines, orderDiscountPaise: 999_999, shippingPaise: 0, taxPaise: 0, pricesIncludeTax: true });
  assert.equal(over.totalPaise, 0);
});

test("free shipping discount reduces shipping only", () => {
  const t = assembleDraftTotals({ lines: [{ id: "a", unitPaise: 1000, qty: 1 }], orderDiscountPaise: 0, shippingPaise: 500, shippingDiscountPaise: 900, taxPaise: 0, pricesIncludeTax: true });
  assert.equal(t.shippingNetPaise, 0);
  assert.equal(t.totalPaise, 1000);
});

test("price override requires a reason", () => {
  const base = new Map([["v1", 1000]]);
  assert.ok(overrideProblems([{ variantId: "v1", quantity: 1, overridePaise: 900 }], base));
  assert.equal(overrideProblems([{ variantId: "v1", quantity: 1, overridePaise: 900, overrideReason: "loyal" }], base), null);
  assert.equal(overrideProblems([{ variantId: "v1", quantity: 1, overridePaise: 1000 }], base), null);
});

test("schema rejects hostile numbers", () => {
  assert.equal(draftInputSchema.safeParse({ lines: [{ variantId: "x", quantity: 0 }] }).success, false);
  assert.equal(draftInputSchema.safeParse({ lines: [{ variantId: "x", quantity: 1, overridePaise: -1 }] }).success, false);
  assert.equal(draftInputSchema.safeParse({ customLines: [{ title: "t", unitPaise: 1.5, quantity: 1 }] }).success, false);
  assert.equal(draftInputSchema.safeParse({}).success, true);
});
