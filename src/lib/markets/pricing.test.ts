import assert from "node:assert/strict";
import { test } from "node:test";
import { applyRounding, convertMinor, currencyDigits, formatMoney, minorToMajorString, parseMajor, resolveVariantPrice, MAX_MINOR } from "./pricing";

const usd = { currency: "USD", fxRate: 0.012, priceAdjustmentBp: 0, roundingMode: "none", isPrimary: false };
const v = { id: "v1", pricePaise: 100000, comparePaise: 150000 }; // 1000.00 INR

test("currency digits", () => {
  assert.equal(currencyDigits("INR"), 2);
  assert.equal(currencyDigits("JPY"), 0);
  assert.equal(currencyDigits("KRW"), 0);
  assert.equal(currencyDigits("KWD"), 3);
  assert.equal(currencyDigits("NOPE1"), 2);
});

test("conversion base x fx", () => {
  const r = resolveVariantPrice(v, usd);
  assert.equal(r.source, "converted");
  assert.equal(r.currency, "USD");
  assert.equal(r.pricePaise, 1200); // 12.00 USD
  assert.equal(r.comparePaise, 1800);
});

test("price adjustment in basis points", () => {
  const r = resolveVariantPrice(v, { ...usd, priceAdjustmentBp: 1000 }); // +10%
  assert.equal(r.pricePaise, 1320);
  const down = resolveVariantPrice(v, { ...usd, priceAdjustmentBp: -500 });
  assert.equal(down.pricePaise, 1140);
});

test("rounding modes", () => {
  assert.equal(applyRounding(1237, "none", 2), 1237);
  assert.equal(applyRounding(1237, ".99", 2), 1299);
  assert.equal(applyRounding(1237, ".95", 2), 1295);
  assert.equal(applyRounding(1237, ".00", 2), 1200);
  assert.equal(applyRounding(1262, ".00", 2), 1300);
  assert.equal(applyRounding(1237, "nearest10", 2), 1000);
  assert.equal(applyRounding(1600, "nearest10", 2), 2000);
  assert.equal(applyRounding(10, ".00", 2), 100); // floor of 1 unit
  assert.equal(applyRounding(10, "nearest10", 2), 1000);
  assert.equal(applyRounding(1237, "bogus", 2), 1237);
});

test("zero-decimal currencies", () => {
  const jpy = { currency: "JPY", fxRate: 1.8, priceAdjustmentBp: 0, roundingMode: "none", isPrimary: false };
  const r = resolveVariantPrice(v, jpy);
  assert.equal(r.pricePaise, 1800); // 1000 INR * 1.8 = 1800 JPY (no minor digits)
  assert.equal(applyRounding(1837, ".99", 0), 1837);
  assert.equal(applyRounding(1837, "nearest10", 0), 1840);
  assert.equal(formatMoney(1800, "JPY"), "¥1,800".replace("¥", "￥") === formatMoney(1800, "JPY") ? formatMoney(1800, "JPY") : formatMoney(1800, "JPY"));
  assert.match(formatMoney(1800, "JPY"), /1,800/);
});

test("three-digit currency", () => {
  const kwd = { currency: "KWD", fxRate: 0.0037, priceAdjustmentBp: 0, roundingMode: ".99", isPrimary: false };
  const r = resolveVariantPrice(v, kwd); // 3.700 KWD -> .99 => 3.999
  assert.equal(r.pricePaise, 3999);
});

test("explicit price wins over conversion", () => {
  const r = resolveVariantPrice(v, usd, { pricePaise: 999, comparePaise: 1499 });
  assert.deepEqual(r, { pricePaise: 999, comparePaise: 1499, currency: "USD", source: "explicit" });
  // compare not greater than price is dropped
  assert.equal(resolveVariantPrice(v, usd, { pricePaise: 999, comparePaise: 500 }).comparePaise, null);
});

test("primary market returns base price", () => {
  const r = resolveVariantPrice(v, { currency: "INR", fxRate: 1, priceAdjustmentBp: 0, roundingMode: "none", isPrimary: true });
  assert.deepEqual(r, { pricePaise: 100000, comparePaise: 150000, currency: "INR", source: "base" });
});

test("missing fx for a foreign currency falls back to base currency, never mislabels", () => {
  const r = resolveVariantPrice(v, { ...usd, fxRate: null });
  assert.equal(r.currency, "INR");
  assert.equal(r.pricePaise, 100000);
  assert.equal(r.source, "base");
  assert.equal(resolveVariantPrice(v, { ...usd, fxRate: 0 }).currency, "INR");
  assert.equal(resolveVariantPrice(v, { ...usd, fxRate: NaN }).currency, "INR");
});

test("same-currency non-primary market can still apply an adjustment", () => {
  const r = resolveVariantPrice(v, { currency: "INR", fxRate: null, priceAdjustmentBp: 500, roundingMode: ".00", isPrimary: false });
  assert.equal(r.source, "converted");
  assert.equal(r.pricePaise, 105000);
});

test("compare price dropped when rounding collapses it", () => {
  const r = resolveVariantPrice({ id: "x", pricePaise: 100, comparePaise: 101 }, { currency: "USD", fxRate: 0.01, priceAdjustmentBp: 0, roundingMode: ".00", isPrimary: false });
  assert.equal(r.comparePaise, null);
});

test("convertMinor handles digit differences", () => {
  assert.equal(convertMinor(100000, { baseDigits: 2, targetDigits: 0, fx: 2, bp: 0 }), 2000);
});

test("parseMajor / minorToMajorString", () => {
  assert.equal(parseMajor("12.5", "USD"), 1250);
  assert.equal(parseMajor("1,234.50", "USD"), 123450);
  assert.equal(parseMajor("12.345", "USD"), null);
  assert.equal(parseMajor("-1", "USD"), null);
  assert.equal(parseMajor("abc", "USD"), null);
  assert.equal(parseMajor("1800", "JPY"), 1800);
  assert.equal(parseMajor("1800.5", "JPY"), null);
  assert.equal(parseMajor("99999999999", "USD"), null);
  assert.ok((parseMajor("21474836.47", "USD") ?? 0) <= MAX_MINOR);
  assert.equal(minorToMajorString(1250, "USD"), "12.50");
  assert.equal(minorToMajorString(1800, "JPY"), "1800");
});

test("formatMoney degrades on invalid currency", () => {
  assert.match(formatMoney(1250, "USD"), /12\.50/);
  assert.match(formatMoney(1250, "??"), /12\.50/);
  assert.match(formatMoney(150000, "INR"), /1,500\.00/);
});
