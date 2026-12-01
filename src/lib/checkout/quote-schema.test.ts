import test from "node:test";
import assert from "node:assert/strict";
import { quoteSchema } from "./schema";

test("a first-time visitor with no country chosen still gets a valid quote request", () => {
  // This is exactly what the checkout page sends when the cart has no saved country.
  const r = quoteSchema.safeParse({ country: undefined, state: undefined, postalCode: undefined });
  assert.equal(r.success, true);
});

test("a chosen country is normalised to upper case", () => {
  const r = quoteSchema.safeParse({ country: " in " });
  assert.equal(r.success && r.data.country, "IN");
});

test("a malformed country is still rejected", () => {
  assert.equal(quoteSchema.safeParse({ country: "India" }).success, false);
  assert.equal(quoteSchema.safeParse({ country: "1" }).success, false);
  assert.equal(quoteSchema.safeParse({ country: "<script>" }).success, false);
});
