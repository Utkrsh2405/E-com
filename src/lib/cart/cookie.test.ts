import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { decodeCart, encodeCart } from "./cookie";

const saved = { cart: process.env.CART_SECRET, auth: process.env.AUTH_SECRET };
function restore(name: "CART_SECRET" | "AUTH_SECRET", value: string | undefined) {
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
}
afterEach(() => {
  restore("CART_SECRET", saved.cart);
  restore("AUTH_SECRET", saved.auth);
});

const lines = [{ v: "variant_1", q: 2 }];

test("a blank CART_SECRET, as in .env.example, falls back to AUTH_SECRET", () => {
  process.env.CART_SECRET = "";
  process.env.AUTH_SECRET = "test-auth-secret";
  assert.deepEqual(decodeCart(encodeCart(lines)), lines);
});

test("signing fails when neither secret is set", () => {
  process.env.CART_SECRET = "";
  process.env.AUTH_SECRET = "";
  assert.throws(() => encodeCart(lines), /CART_SECRET or AUTH_SECRET/);
});

test("a cart signed with another secret is rejected", () => {
  process.env.CART_SECRET = "";
  process.env.AUTH_SECRET = "one";
  const cookie = encodeCart(lines);
  process.env.AUTH_SECRET = "two";
  assert.deepEqual(decodeCart(cookie), []);
});
