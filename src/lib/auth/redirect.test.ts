import test from "node:test";
import assert from "node:assert/strict";
import { safeNextPath } from "./redirect";

test("accepts same-origin relative paths", () => {
  assert.equal(safeNextPath("/admin/orders?page=2", "/x"), "/admin/orders?page=2");
  assert.equal(safeNextPath("/account/orders/123", "/x"), "/account/orders/123");
});

test("rejects open-redirect vectors", () => {
  for (const bad of [
    "//evil.com", "/\\evil.com", "https://evil.com", "javascript:alert(1)", "evil.com", "", "  ", "/\t/evil.com",
    "/%0d%0a" + "\r\nx", "/a\\b", "///evil.com", undefined, null, 5,
  ]) {
    assert.equal(safeNextPath(bad, "/fallback"), "/fallback", String(bad));
  }
});

test("rejects auth pages / api and overlong values", () => {
  for (const bad of ["/login", "/login?x=1", "/api/auth/signout", "/account/login", "/account/signup", "/signup", "/admin-login"]) {
    assert.equal(safeNextPath(bad, "/f"), "/f");
  }
  assert.equal(safeNextPath("/a".repeat(400), "/f"), "/f");
  assert.equal(safeNextPath("/loginx", "/f"), "/loginx");
});
