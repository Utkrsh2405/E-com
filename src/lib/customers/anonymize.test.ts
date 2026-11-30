import test from "node:test";
import assert from "node:assert/strict";
import { anonymizedIdentity, isAnonymizeConfirmed, scrubShippingAddress } from "./anonymize";

test("identity is deterministic, unique per id and not an email address the person owns", () => {
  const a = anonymizedIdentity("clx1234567890abcdef");
  assert.equal(a.email, anonymizedIdentity("clx1234567890abcdef").email);
  assert.notEqual(a.email, anonymizedIdentity("clx1234567890abcdeg").email);
  assert.ok(a.email.endsWith("@anonymized.invalid"));
});

test("shipping address scrub removes PII, keeps country/state", () => {
  const s = scrubShippingAddress({ name: "Asha", phone: "999", line1: "1 Main", city: "X", state: "Karnataka", postalCode: "560001", country: "in" });
  assert.deepEqual(s, { name: "Anonymized", country: "IN", state: "Karnataka" });
  assert.equal(scrubShippingAddress(null), null);
});

test("confirmation requires the exact word", () => {
  assert.equal(isAnonymizeConfirmed("ANONYMIZE"), true);
  assert.equal(isAnonymizeConfirmed(" ANONYMIZE "), true);
  assert.equal(isAnonymizeConfirmed("anonymize"), false);
  assert.equal(isAnonymizeConfirmed(undefined), false);
});
