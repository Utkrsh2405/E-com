import assert from "node:assert/strict";
import { test } from "node:test";
import { FALLBACK_ITEMS, withoutDefaultCart } from "./schema";

test("the default menu drops its Cart link only when the header shows a cart icon", () => {
  assert.equal(withoutDefaultCart(FALLBACK_ITEMS, true).some((i) => i.href === "/cart"), false);
  assert.equal(withoutDefaultCart(FALLBACK_ITEMS, false).some((i) => i.href === "/cart"), true);
});

test("a menu the merchant saved keeps its Cart link", () => {
  const saved = [{ label: "Shop", href: "/products" }, { label: "Bag", href: "/cart" }];
  assert.deepEqual(withoutDefaultCart(saved, true), saved);
});
