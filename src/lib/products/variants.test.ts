import test from "node:test";
import assert from "node:assert/strict";
import { addTags, normalizeTags, parseTagInput, removeTags } from "./tags";
import {
  adjustMinor, comboKey, generateCombos, mergeVariants, missingCombos, normalizeOptions, validateVariantOptions,
  type OptionSlots,
} from "./variants";
import { applyRounding, convertPrice } from "./market-preview";
import { rupeesToPaise } from "./schema";

type V = OptionSlots & { id?: string; price?: string };
const make = (values: string[]): V => ({ price: "new" , option1: values[0] ?? null });
const opts = (...o: [string, string[]][]) => o.map(([name, values]) => ({ name, values }));

test("generateCombos builds the cartesian product", () => {
  const r = generateCombos(opts(["Size", ["S", "M"]], ["Color", ["Red", "Blue", "Green"]]));
  assert.equal(r.combos.length, 6);
  assert.deepEqual(r.combos[0], ["S", "Red"]);
  assert.deepEqual(r.combos[5], ["M", "Green"]);
  assert.equal(r.truncated, false);
});

test("generateCombos caps at 100 and flags truncation", () => {
  const big = Array.from({ length: 11 }, (_, i) => `v${i}`);
  const r = generateCombos(opts(["A", big], ["B", big]));
  assert.equal(r.total, 121);
  assert.equal(r.combos.length, 100);
  assert.equal(r.truncated, true);
});

test("normalizeOptions trims, dedupes, drops empties, caps at 3", () => {
  const r = normalizeOptions([
    { name: " Size ", values: ["S", "s", " M ", ""] },
    { name: "size", values: ["X"] },
    { name: "Empty", values: [] },
    { name: "Color", values: ["Red"] },
    { name: "A", values: ["1"] },
    { name: "B", values: ["1"] },
  ]);
  assert.deepEqual(r.map((o) => o.name), ["Size", "Color", "A"]);
  assert.deepEqual(r[0].values, ["S", "M"]);
});

test("mergeVariants keeps existing variants by option values", () => {
  const old: V[] = [
    { id: "a", option1: "S", price: "10" },
    { id: "b", option1: "M", price: "20" },
  ];
  const o1 = opts(["Size", ["S", "M"]]);
  const o2 = opts(["Size", ["M", "L"]]);
  const r = mergeVariants(old, o1, o2, make);
  assert.deepEqual(r.variants.map((v) => v.id), ["b", undefined]);
  assert.equal(r.variants[0].price, "20");
  assert.equal(r.added, 1);
  assert.deepEqual(r.dropped.map((v) => v.id), ["a"]);
});

test("mergeVariants adopts the default variant when the first option is added", () => {
  const old: V[] = [{ id: "d", option1: null, price: "99" }];
  const r = mergeVariants(old, [], opts(["Size", ["S", "M"]]), make);
  assert.equal(r.variants[0].id, "d");
  assert.equal(r.variants[0].option1, "S");
  assert.equal(r.variants[1].id, undefined);
  assert.equal(r.dropped.length, 0);
});

test("mergeVariants with a second option keeps each old variant exactly once", () => {
  const old: V[] = [{ id: "s", option1: "S" }, { id: "m", option1: "M" }];
  const r = mergeVariants(old, opts(["Size", ["S", "M"]]), opts(["Size", ["S", "M"]], ["Color", ["Red", "Blue"]]), (v) => ({ option1: v[0] }));
  const ids = r.variants.map((v) => v.id).filter(Boolean);
  assert.deepEqual(ids.sort(), ["m", "s"]);
  assert.equal(r.variants.length, 4);
});

test("mergeVariants respects excluded (removed) combos", () => {
  const ex = new Set([comboKey(["L"])]);
  const r = mergeVariants([], [], opts(["Size", ["M", "L"]]), make, ex);
  assert.equal(r.variants.length, 1);
  assert.equal(r.variants[0].option1, "M");
});

test("mergeVariants collapses to a single default variant when options are cleared", () => {
  const r = mergeVariants([{ id: "a", option1: "S" }, { id: "b", option1: "M" }] as V[], opts(["Size", ["S", "M"]]), [], make);
  assert.equal(r.variants.length, 1);
  assert.equal(r.variants[0].id, "a");
  assert.equal(r.variants[0].option1, null);
  assert.deepEqual(r.dropped.map((v) => v.id), ["b"]);
});

test("missingCombos lists removed combos", () => {
  const m = missingCombos([{ option1: "S" }], opts(["Size", ["S", "M"]]));
  assert.deepEqual(m, [["M"]]);
});

test("validateVariantOptions flags duplicates, unknown values and missing values", () => {
  const o = opts(["Size", ["S", "M"]]);
  assert.equal(validateVariantOptions(o, [{ option1: "S" }, { option1: "M" }]), null);
  assert.match(validateVariantOptions(o, [{ option1: "S" }, { option1: "s" }])!, /Duplicate/);
  assert.match(validateVariantOptions(o, [{ option1: "XL" }])!, /not a value/);
  assert.match(validateVariantOptions(o, [{ option1: "" }])!, /missing/);
  assert.match(validateVariantOptions([], [{}, {}])!, /require at least one option/);
  assert.equal(validateVariantOptions([], [{}]), null);
  assert.match(validateVariantOptions(o, Array.from({ length: 101 }, () => ({ option1: "S" })))!, /at most 100/);
});

test("tag normalization", () => {
  assert.deepEqual(normalizeTags(["  Summer ", "summer", "New  Arrival", "", "<b>x</b>"]), ["Summer", "New Arrival", "b x /b"]);
  assert.equal(normalizeTags(["a".repeat(100)])[0].length, 40);
  assert.equal(normalizeTags(Array.from({ length: 80 }, (_, i) => `t${i}`)).length, 50);
  assert.deepEqual(parseTagInput("a, b\nc;A"), ["a", "b", "c"]);
  assert.deepEqual(addTags(["a"], ["A", "b"]), ["a", "b"]);
  assert.deepEqual(removeTags(["a", "B"], ["b"]), ["a"]);
});

test("price helpers", () => {
  assert.equal(adjustMinor(10000, 10), 11000);
  assert.equal(adjustMinor(10000, -150), 0);
  assert.equal(rupeesToPaise("499.50"), 49950);
  assert.equal(rupeesToPaise("-1"), null);
  assert.equal(applyRounding(1234, ".99"), 1299);
  assert.equal(applyRounding(1250, ".00"), 1300);
  assert.equal(applyRounding(1234, "none"), 1234);
  assert.equal(convertPrice(10000, { fxRate: 0.012, priceAdjustmentBp: 1000, roundingMode: "none" }), 132);
  assert.equal(convertPrice(10000, { fxRate: null, priceAdjustmentBp: 0, roundingMode: "none" }), null);
});
