import assert from "node:assert/strict";
import { test } from "node:test";
import { checkoutConfigSchema, parseCheckoutConfig, parseStoreProfile, storeProfileSchema, DEFAULT_STORE_PROFILE } from "./schema";

const base = { name: "Shop", address: {}, timezone: "Asia/Kolkata", weightUnit: "g", orderPrefix: "#", social: {}, policies: {} };

test("accepts a minimal profile and blanks become undefined", () => {
  const r = storeProfileSchema.safeParse({ ...base, email: "", phone: "", logoUrl: "" });
  assert.ok(r.success);
  assert.equal(r.data.email, undefined);
});

test("rejects javascript:, data: and protocol-relative URLs", () => {
  for (const bad of ["javascript:alert(1)", "data:text/html,x", "//evil.com/x.png", "http://insecure.com/a"]) {
    assert.equal(storeProfileSchema.safeParse({ ...base, social: { instagram: bad } }).success, false, bad);
  }
  assert.equal(storeProfileSchema.safeParse({ ...base, logoUrl: "javascript:1" }).success, false);
  assert.ok(storeProfileSchema.safeParse({ ...base, logoUrl: "/uploads/a.png", social: { x: "https://x.com/a" } }).success);
});

test("rejects bad timezone, prefix and phone", () => {
  assert.equal(storeProfileSchema.safeParse({ ...base, timezone: "Mars/Base" }).success, false);
  assert.equal(storeProfileSchema.safeParse({ ...base, orderPrefix: "<b>" }).success, false);
  assert.equal(storeProfileSchema.safeParse({ ...base, phone: "abc" }).success, false);
});

test("tolerant parsers fall back to defaults", () => {
  assert.deepEqual(parseStoreProfile({ garbage: 1 }), DEFAULT_STORE_PROFILE);
  assert.equal(parseCheckoutConfig("x").returnWindowDays, 7);
  assert.equal(parseCheckoutConfig({ lowStockThreshold: 9 }).lowStockThreshold, 9);
});

test("checkout config bounds", () => {
  const ok = { guestCheckout: true, requirePhone: false, orderNote: true, lowStockThreshold: 3, returnWindowDays: 14, codMaxPaise: null };
  assert.ok(checkoutConfigSchema.safeParse(ok).success);
  assert.equal(checkoutConfigSchema.safeParse({ ...ok, returnWindowDays: -1 }).success, false);
  assert.equal(checkoutConfigSchema.safeParse({ ...ok, lowStockThreshold: 1.5 }).success, false);
});
