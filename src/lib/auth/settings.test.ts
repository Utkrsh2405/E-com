import test from "node:test";
import assert from "node:assert/strict";
import { normalizeAuthSettings } from "./settings-validate";
import { DEFAULT_AUTH_SETTINGS } from "./settings-types";

test("normalize falls back to defaults on garbage", () => {
  assert.deepEqual(normalizeAuthSettings(null), DEFAULT_AUTH_SETTINGS);
  assert.deepEqual(normalizeAuthSettings("x"), DEFAULT_AUTH_SETTINGS);
  assert.deepEqual(normalizeAuthSettings([]), DEFAULT_AUTH_SETTINGS);
});

test("normalize clamps ranges and forces staff password on", () => {
  const r = normalizeAuthSettings({ otpTtlMinutes: 999, minPasswordLength: 1, staffMethods: { password: false, google: true } });
  assert.equal(r.otpTtlMinutes, 30);
  assert.equal(r.minPasswordLength, 8);
  assert.equal(r.staffMethods.password, true);
  assert.equal(r.staffMethods.google, true);
});

test("normalize lowercases domains and drops non-strings", () => {
  const r = normalizeAuthSettings({ allowedStaffEmailDomains: ["Acme.COM", 5, null] });
  assert.deepEqual(r.allowedStaffEmailDomains, ["acme.com"]);
});
