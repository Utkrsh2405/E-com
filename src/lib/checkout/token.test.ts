import { test } from "node:test";
import assert from "node:assert/strict";

process.env.CART_SECRET = "test-secret-for-token-tests";
import * as t from "./token";

test("token round-trips for the same order only", () => {
  const tok = t.signOrderToken("ord_1");
  assert.equal(t.verifyOrderToken("ord_1", tok), true);
  assert.equal(t.verifyOrderToken("ord_2", tok), false);
});

test("token and cookie are not interchangeable (purpose binding)", () => {
  assert.equal(t.verifyOrderCookie("ord_1", t.signOrderToken("ord_1")), false);
  assert.equal(t.verifyOrderToken("ord_1", t.signOrderCookie("ord_1")), false);
  assert.equal(t.verifyOrderCookie("ord_1", t.signOrderCookie("ord_1")), true);
  assert.equal(t.verifyOrderCookie("ord_2", t.signOrderCookie("ord_1")), false);
});

test("expired and malformed values are rejected", () => {
  assert.equal(t.verifyOrderToken("ord_1", t.signOrderToken("ord_1", -10)), false);
  for (const bad of [undefined, "", "abc", "1.2.3", "99999999999.x", "-5.sig", `${Math.floor(Date.now() / 1000) + 100}.`]) {
    assert.equal(t.verifyOrderToken("ord_1", bad), false);
    assert.equal(t.verifyOrderCookie("ord_1", bad), false);
  }
});

test("tampered signature or expiry is rejected", () => {
  const tok = t.signOrderToken("ord_1");
  const [exp, sig] = tok.split(".");
  assert.equal(t.verifyOrderToken("ord_1", `${Number(exp) + 1000}.${sig}`), false);
  assert.equal(t.verifyOrderToken("ord_1", `${exp}.${sig.slice(0, -1)}A`), false);
});

test("default TTLs: token 2h, cookie 24h", () => {
  assert.equal(t.ORDER_TOKEN_TTL_SECONDS, 7200);
  assert.equal(t.ORDER_COOKIE_TTL_SECONDS, 86400);
});

test("successPath points at the confirm handler; isSafeOrderId guards path chars", () => {
  assert.match(t.successPath("ord_1"), /^\/checkout\/confirm\/ord_1\?t=/);
  assert.equal(t.isSafeOrderId("clx123abc"), true);
  assert.equal(t.isSafeOrderId("a/b"), false);
  assert.equal(t.isSafeOrderId("a;path=/"), false);
});
