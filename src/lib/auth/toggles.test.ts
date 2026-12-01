import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_AUTH_SETTINGS } from "./settings-types";
import { normalizeAuthSettings } from "./settings-validate";
import { isMethodAllowed } from "./policy";

test("defaults: no surprise public or staff social buttons", () => {
  assert.equal(DEFAULT_AUTH_SETTINGS.customerMethods.google, false);
  assert.equal(DEFAULT_AUTH_SETTINGS.customerMethods.meta, false);
  assert.equal(DEFAULT_AUTH_SETTINGS.staffMethods.google, false);
  assert.equal(DEFAULT_AUTH_SETTINGS.staffMethods.meta, false);
  assert.equal(DEFAULT_AUTH_SETTINGS.staffMethods.password, true);
});

test("normalize keeps explicit switches and ignores non-booleans", () => {
  const r = normalizeAuthSettings({ customerMethods: { google: true, meta: "yes" }, staffMethods: { meta: true } });
  assert.equal(r.customerMethods.google, true);
  assert.equal(r.customerMethods.meta, false);
  assert.equal(r.staffMethods.meta, true);
  assert.equal(r.staffMethods.google, false);
});

test("policy is enforced per portal", () => {
  const s = normalizeAuthSettings({ customerMethods: { google: true }, staffMethods: { google: false, emailOtp: true } });
  assert.equal(isMethodAllowed(s, false, "google", "a@x.com"), true);
  assert.equal(isMethodAllowed(s, true, "google", "a@x.com"), false);
  assert.equal(isMethodAllowed(s, true, "emailOtp", "a@x.com"), true);
  assert.equal(isMethodAllowed(s, false, "emailOtp", "a@x.com"), true);
  assert.equal(isMethodAllowed(s, true, "password", "a@x.com"), true);
  assert.equal(isMethodAllowed(s, false, "meta", "a@x.com"), false);
});
