import test from "node:test";
import assert from "node:assert/strict";
import { productSchema } from "./schema";
import { normalizeProduct } from "./save-normalize";
import { csvCell } from "./csv";

const variant = (o: Record<string, unknown> = {}) => ({ sku: "A-1", price: "100", stock: 5, option1: "S", ...o });
const parse = (o: Record<string, unknown> = {}) =>
  productSchema.parse({ title: "T", status: "DRAFT", templateId: "default", options: [{ name: "Size", values: ["S", "M"] }], variants: [variant()], ...o });

test("valid product normalizes money to minor units and tags", () => {
  const r = normalizeProduct(parse({ tags: ["a", "A", " b "], variants: [variant({ price: "499.50", compare: "600" })] }), new Set());
  assert.ok(r.ok);
  if (r.ok) {
    assert.equal(r.data.variants[0].pricePaise, 49950);
    assert.equal(r.data.variants[0].comparePaise, 60000);
    assert.deepEqual(r.data.tags, ["a", "b"]);
    assert.equal(r.data.variants[0].title, "S");
  }
});

test("rejects duplicate SKUs, duplicate combos and unknown markets", () => {
  assert.equal(normalizeProduct(parse({ variants: [variant(), variant({ option1: "M" })] }), new Set()).ok, false);
  assert.equal(normalizeProduct(parse({ variants: [variant(), variant({ sku: "B" })] }), new Set()).ok, false);
  const bad = normalizeProduct(parse({ variants: [variant({ market: { m1: { price: "5", compare: "" } } })] }), new Set());
  assert.equal(bad.ok, false);
  assert.equal(normalizeProduct(parse({ variants: [variant({ market: { m1: { price: "5", compare: "" } } })] }), new Set(["m1"])).ok, true);
});

test("rejects negative/invalid prices and variant image outside gallery", () => {
  assert.throws(() => parse({ variants: [variant({ price: "-5" })] }));
  const r = normalizeProduct(parse({ variants: [variant({ imageMediaId: "x" })] }), new Set());
  assert.equal(r.ok, false);
});

test("metafield validation by type", () => {
  assert.equal(normalizeProduct(parse({ metafields: [{ key: "w", label: "", type: "number", value: "abc" }] }), new Set()).ok, false);
  assert.equal(normalizeProduct(parse({ metafields: [{ key: "u", label: "", type: "url", value: "javascript:alert(1)" }] }), new Set()).ok, false);
  assert.equal(normalizeProduct(parse({ metafields: [{ key: "u", label: "", type: "url", value: "https://x.com" }] }), new Set()).ok, true);
});

test("csv cells neutralize formulas and quote specials", () => {
  assert.equal(csvCell("=HYPERLINK(1)"), "'=HYPERLINK(1)");
  assert.equal(csvCell("a,b"), '"a,b"');
  assert.equal(csvCell(-5), "-5");
});
