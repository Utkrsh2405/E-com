import test from "node:test";
import assert from "node:assert/strict";
import { computeShippingOptions, etaText, normState, pickZone, type RateRec, type ZoneRec } from "./match";
import { validateZones } from "./validate";
import { isValidPincode, lookupState } from "./pincode";
import { fromMinor, toMinor } from "./money";

const rate = (o: Partial<RateRec>): RateRec => ({
  id: "r" + Math.random(), name: "Std", type: "FLAT", pricePaise: 5000, currency: null, minWeightGrams: null, maxWeightGrams: null,
  minSubtotalPaise: null, maxSubtotalPaise: null, freeOverPaise: null, etaMinDays: null, etaMaxDays: null, codAvailable: true,
  codFeePaise: 0, isActive: true, position: 0, ...o,
});
const zone = (o: Partial<ZoneRec>): ZoneRec => ({ id: "z" + Math.random(), name: "Z", countries: ["IN"], states: [], isActive: true, position: 0, rates: [rate({})], ...o });
const q = { country: "IN", subtotalPaise: 100000, weightGrams: 500, currency: "INR" };

test("zone specificity: state > country > rest of world", () => {
  const row = zone({ name: "row", countries: ["*"] });
  const india = zone({ name: "india", countries: ["IN"] });
  const ka = zone({ name: "ka", countries: ["IN"], states: ["Karnataka"] });
  const zs = [row, india, ka];
  assert.equal(pickZone(zs, "IN", "karnataka")?.name, "ka");
  assert.equal(pickZone(zs, "IN", "Goa")?.name, "india");
  assert.equal(pickZone(zs, "IN")?.name, "india");
  assert.equal(pickZone(zs, "US")?.name, "row");
  assert.equal(pickZone([ka], "IN", "Goa"), null);
});
test("empty/inactive zones are skipped in favour of the next tier", () => {
  const empty = zone({ name: "empty", states: ["Goa"], rates: [] });
  const india = zone({ name: "india" });
  assert.equal(pickZone([empty, india], "IN", "Goa")?.name, "india");
  assert.equal(pickZone([zone({ isActive: false })], "IN"), null);
});
test("weight band boundaries: min inclusive, max exclusive", () => {
  const zs = [zone({ rates: [rate({ id: "a", type: "WEIGHT_BASED", minWeightGrams: 0, maxWeightGrams: 500 }), rate({ id: "b", type: "WEIGHT_BASED", minWeightGrams: 500, maxWeightGrams: 1000 })] })];
  const ids = (w: number) => computeShippingOptions(zs, { ...q, weightGrams: w }).map((o) => o.rateId);
  assert.deepEqual(ids(499), ["a"]);
  assert.deepEqual(ids(500), ["b"]);
  assert.deepEqual(ids(1000), []);
});
test("subtotal band + free-over inclusive", () => {
  const zs = [zone({ rates: [rate({ id: "p", type: "PRICE_BASED", minSubtotalPaise: 0, maxSubtotalPaise: 50000, pricePaise: 9900 }), rate({ id: "f", name: "Std", freeOverPaise: 50000, pricePaise: 4000 })] })];
  const at = (s: number) => computeShippingOptions(zs, { ...q, subtotalPaise: s });
  assert.equal(at(49999).find((o) => o.rateId === "f")?.pricePaise, 4000);
  assert.equal(at(50000).find((o) => o.rateId === "f")?.free, true);
  assert.equal(at(50000).find((o) => o.rateId === "p"), undefined);
});
test("FREE rate with threshold only appears once met; sorting cheapest first", () => {
  const zs = [zone({ rates: [rate({ id: "x", pricePaise: 8000, etaMinDays: 1, etaMaxDays: 2 }), rate({ id: "f", type: "FREE", freeOverPaise: 100000 }), rate({ id: "c", pricePaise: 3000 })] })];
  assert.deepEqual(computeShippingOptions(zs, { ...q, subtotalPaise: 99999 }).map((o) => o.rateId), ["c", "x"]);
  assert.deepEqual(computeShippingOptions(zs, { ...q, subtotalPaise: 100000 }).map((o) => o.rateId), ["f", "c", "x"]);
});
test("COD flags: cod=true hides non-COD rates; fee only when available", () => {
  const zs = [zone({ rates: [rate({ id: "a", codAvailable: true, codFeePaise: 4900 }), rate({ id: "b", codAvailable: false, codFeePaise: 999, pricePaise: 100 })] })];
  const all = computeShippingOptions(zs, q);
  assert.equal(all.find((o) => o.rateId === "b")?.codFeePaise, 0);
  assert.deepEqual(computeShippingOptions(zs, { ...q, cod: true }).map((o) => o.rateId), ["a"]);
});
test("currency falls back to query currency; rate currency wins", () => {
  const zs = [zone({ rates: [rate({ id: "a", currency: "USD" }), rate({ id: "b" })] })];
  const o = computeShippingOptions(zs, q);
  assert.equal(o.find((x) => x.rateId === "a")?.currency, "USD");
  assert.equal(o.find((x) => x.rateId === "b")?.currency, "INR");
});
test("etaText + normState", () => {
  assert.equal(etaText(3, 5), "3-5 days");
  assert.equal(etaText(1, 1), "1 day");
  assert.equal(etaText(null, 4), "Up to 4 days");
  assert.equal(etaText(null, null), null);
  assert.equal(normState("Jammu & Kashmir"), normState("jammu and kashmir"));
});
test("validateZones flags overlap, empty zone, missing rest of world", () => {
  const w = validateZones([zone({ name: "A" }), zone({ name: "B" }), zone({ name: "C", countries: ["US"], rates: [] })]);
  assert.ok(w.some((x) => /both cover IN/.test(x.message)));
  assert.ok(w.some((x) => /no rates/.test(x.message)));
  assert.ok(w.some((x) => /Rest of world/.test(x.message)));
  assert.equal(validateZones([zone({ countries: ["IN"], states: ["Goa"] }), zone({ countries: ["IN"] }), zone({ countries: ["*"] })]).length, 0);
});
test("pincode lookup", () => {
  assert.equal(lookupState("560001"), "Karnataka");
  assert.equal(lookupState("110001"), "Delhi");
  assert.equal(lookupState("400001"), "Maharashtra");
  assert.equal(lookupState("403001"), "Goa");
  assert.equal(lookupState("248001"), "Uttarakhand");
  assert.equal(lookupState("834001"), "Jharkhand");
  assert.equal(lookupState("600001"), "Tamil Nadu");
  assert.equal(lookupState("012345"), null);
  assert.equal(lookupState("5600"), null);
  assert.equal(lookupState("56000a"), null);
  assert.equal(isValidPincode(" 560001 "), true);
});
test("money helpers", () => {
  assert.equal(toMinor("199.50", "INR"), 19950);
  assert.equal(toMinor("500", "JPY"), 500);
  assert.equal(toMinor("-1", "INR"), null);
  assert.equal(toMinor("1e5", "INR"), null);
  assert.equal(toMinor("", "INR"), null);
  assert.equal(fromMinor(19950, "INR"), "199.50");
});
