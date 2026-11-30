import test from "node:test";
import assert from "node:assert/strict";
import { computeTax, pickRule, taxOn, type TaxRuleRec } from "./engine";

const rule = (o: Partial<TaxRuleRec>): TaxRuleRec => ({
  name: "R", country: "IN", state: null, rateBp: 1800, inclusive: true, hsnPrefix: null, productType: null, isActive: true, position: 0, ...o,
});

test("inclusive extraction: 118 at 18% -> tax 18", () => {
  assert.deepEqual(taxOn(11800, 1800, true), { tax: 1800, net: 10000 });
});
test("exclusive addition: 100 at 18% -> tax 18", () => {
  assert.deepEqual(taxOn(10000, 1800, false), { tax: 1800, net: 10000 });
});
test("zero rate yields no tax", () => {
  const r = computeTax({ lines: [{ unitPaise: 5000, quantity: 2 }], shippingPaise: 0, country: "IN", state: "Kerala" }, [rule({ rateBp: 0 })], "Karnataka");
  assert.equal(r.taxPaise, 0);
  assert.equal(r.totalExTax, 10000);
  assert.deepEqual(r.breakdown, []);
});
test("precedence: state+hsn > state > country+hsn > country > *", () => {
  const rules = [
    rule({ name: "star", country: "*", rateBp: 100 }),
    rule({ name: "country", rateBp: 200 }),
    rule({ name: "country-hsn", hsnPrefix: "61", rateBp: 300 }),
    rule({ name: "state", state: "Kerala", rateBp: 400 }),
    rule({ name: "state-hsn", state: "Kerala", hsnPrefix: "61", rateBp: 500 }),
  ];
  const ctx = { country: "IN", state: "kerala" };
  assert.equal(pickRule(rules, ctx, { hsnCode: "6109" })?.name, "state-hsn");
  assert.equal(pickRule(rules, ctx, { hsnCode: "8517" })?.name, "state");
  assert.equal(pickRule(rules, { country: "IN", state: "Goa" }, { hsnCode: "6109" })?.name, "country-hsn");
  assert.equal(pickRule(rules, { country: "IN", state: "Goa" }, { hsnCode: "8517" })?.name, "country");
  assert.equal(pickRule(rules, { country: "US" }, {})?.name, "star");
});
test("inactive rules and mismatched productType are ignored", () => {
  const rules = [rule({ name: "off", isActive: false }), rule({ name: "books", productType: "Book", rateBp: 0 }), rule({ name: "all" })];
  assert.equal(pickRule(rules, { country: "IN" }, { productType: "Shirt" })?.name, "all");
  assert.equal(pickRule(rules, { country: "IN" }, { productType: "book" })?.name, "books");
});
test("India intrastate splits CGST+SGST; odd paise goes to SGST", () => {
  const r = computeTax({ lines: [{ unitPaise: 10100, quantity: 1 }], shippingPaise: 0, country: "IN", state: "Karnataka", pricesIncludeTax: false }, [rule({ rateBp: 500 })], "Karnataka");
  assert.equal(r.taxPaise, 505);
  assert.deepEqual(r.breakdown, [
    { name: "CGST", ratePct: 2.5, amountPaise: 252 },
    { name: "SGST", ratePct: 2.5, amountPaise: 253 },
  ]);
});
test("India interstate (and unknown state) is IGST", () => {
  const input = { lines: [{ unitPaise: 11800, quantity: 1 }], shippingPaise: 0, country: "IN" };
  const a = computeTax({ ...input, state: "Delhi" }, [rule({})], "Karnataka");
  assert.deepEqual(a.breakdown, [{ name: "IGST", ratePct: 18, amountPaise: 1800 }]);
  assert.equal(a.totalExTax, 10000);
  const b = computeTax(input, [rule({})], "Karnataka");
  assert.equal(b.breakdown[0].name, "IGST");
});
test("rounding is per line then summed", () => {
  // 3 lines of 33 paise inclusive 18%: each tax = 33 - round(33/1.18)=33-28=5 -> 15 total (not round(99 - 99/1.18)=16)
  const r = computeTax({ lines: [1, 2, 3].map(() => ({ unitPaise: 33, quantity: 1 })), shippingPaise: 0, country: "GB", state: null }, [rule({ country: "GB", name: "VAT" })], null);
  assert.equal(r.taxPaise, 15);
  assert.equal(r.breakdown[0].name, "VAT");
});
test("shipping taxed at highest line rate; can be opted out", () => {
  const rules = [rule({ hsnPrefix: "61", rateBp: 500, inclusive: false }), rule({ hsnPrefix: "85", rateBp: 1800, inclusive: false })];
  const lines = [{ unitPaise: 10000, quantity: 1, hsnCode: "6109" }, { unitPaise: 10000, quantity: 1, hsnCode: "8517" }];
  const r = computeTax({ lines, shippingPaise: 5000, country: "IN", state: "Delhi" }, rules, "Karnataka");
  assert.equal(r.taxPaise, 500 + 1800 + 900);
  assert.equal(r.totalExTax, 25000);
  const r2 = computeTax({ lines, shippingPaise: 5000, country: "IN", state: "Delhi", shippingTaxable: false }, rules, "Karnataka");
  assert.equal(r2.taxPaise, 2300);
  assert.equal(r2.totalExTax, 25000);
});
test("no matching rule: no tax, net equals gross", () => {
  const r = computeTax({ lines: [{ unitPaise: 1000, quantity: 3 }], shippingPaise: 100, country: "US" }, [rule({})], "Karnataka");
  assert.equal(r.taxPaise, 0);
  assert.equal(r.totalExTax, 3100);
});
test("pricesIncludeTax overrides the rule flag; negative/NaN-ish quantities clamp", () => {
  const r = computeTax({ lines: [{ unitPaise: 11800, quantity: -2 }, { unitPaise: 11800, quantity: 1 }], shippingPaise: 0, country: "IN", state: "Delhi", pricesIncludeTax: false }, [rule({ inclusive: true })], "Karnataka");
  assert.equal(r.taxPaise, 2124);
});
