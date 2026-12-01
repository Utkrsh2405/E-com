import test from "node:test";
import assert from "node:assert/strict";
import { PRESETS, describeDiscount, discountStatus, emptyValues, parseDiscountValues, percentToBp, rupeesToPaise, valuesFromRow } from "./schema";

const ok = (o: object, batch = false) => parseDiscountValues({ ...emptyValues(), title: "T", code: "save10", ...o }, { batch });

test("percent/rupee parsing", () => {
  assert.equal(percentToBp("12.5"), 1250);
  assert.equal(percentToBp("0"), null);
  assert.equal(percentToBp("101"), null);
  assert.equal(percentToBp("1.234"), null);
  assert.equal(rupeesToPaise("99.5"), 9950);
  assert.equal(rupeesToPaise("-1"), null);
});

test("valid percentage normalizes code and basis points", () => {
  const r = ok({ value: "15" });
  assert.ok(r.ok);
  if (r.ok) {
    assert.equal(r.data.code, "SAVE10");
    assert.equal(r.data.valueBp, 1500);
  }
});

test("validation: bad code, percent, fixed, dates, scope", () => {
  assert.ok(!ok({ code: "a" }).ok);
  assert.ok(!ok({ value: "150" }).ok);
  assert.ok(!ok({ type: "FIXED_AMOUNT", value: "0" }).ok);
  assert.ok(!ok({ startsAt: "2026-02-01T00:00:00Z", endsAt: "2026-01-01T00:00:00Z" }).ok);
  assert.ok(!ok({ scope: "PRODUCTS" }).ok);
  assert.ok(!ok({ title: " " }).ok);
  assert.ok(!ok({ customerEmails: "not-an-email" }).ok);
  assert.ok(!ok({ countries: "India" }).ok);
  assert.ok(!ok({ type: "BUY_X_GET_Y", buyQty: "0" }).ok);
});

test("automatic has no code; batch needs none; hostile payload is rejected", () => {
  const a = ok({ method: "AUTOMATIC", code: "" });
  assert.ok(a.ok && a.data.code === null);
  assert.ok(ok({ code: "" }, true).ok);
  assert.ok(!parseDiscountValues({ title: 5 }).ok);
  assert.ok(!ok({ productIds: ["<script>"], scope: "PRODUCTS" }).ok);
});

test("tiers and BXGY config produced", () => {
  const t = ok({ value: "", tiers: [{ min: "2000", value: "10" }, { min: "1000", value: "5" }] });
  assert.ok(t.ok && t.data.config?.tiers?.[0].minSubtotalPaise === 100000 && t.data.config.tiers[1].valueBp === 1000);
  assert.ok(!ok({ value: "", tiers: [{ min: "1", value: "5" }, { min: "1", value: "6" }] }).ok);
  const b = ok({ type: "BUY_X_GET_Y", buyQty: "2", getQty: "1", getPercent: "100" });
  assert.ok(b.ok && b.data.config?.getPercentBp === 10000);
});

test("round trip valuesFromRow and describe", () => {
  const r = ok({ value: "12.5", maxDiscount: "500", minSubtotal: "999" });
  assert.ok(r.ok);
  if (!r.ok) return;
  const v = valuesFromRow(r.data);
  assert.equal(v.value, "12.5");
  const text = describeDiscount(v).join(" ");
  assert.match(text, /12\.5% off the whole order/);
  assert.match(text, /SAVE10/);
  assert.match(text, /Capped at/);
});

test("status chips", () => {
  const now = new Date("2026-06-01");
  const base = { isActive: true, startsAt: null, endsAt: null, usageLimit: null, usedCount: 0 };
  assert.equal(discountStatus(base, now), "active");
  assert.equal(discountStatus({ ...base, startsAt: new Date("2026-07-01") }, now), "scheduled");
  assert.equal(discountStatus({ ...base, endsAt: new Date("2026-05-01") }, now), "expired");
  assert.equal(discountStatus({ ...base, usageLimit: 3, usedCount: 3 }, now), "used_up");
  assert.equal(discountStatus({ ...base, isActive: false }, now), "inactive");
});

test("every preset parses once it has a valid code", () => {
  for (const p of PRESETS) {
    const r = parseDiscountValues({ ...emptyValues(), ...p.values });
    assert.ok(r.ok, `${p.id}: ${JSON.stringify(!r.ok && r.errors)}`);
  }
});
