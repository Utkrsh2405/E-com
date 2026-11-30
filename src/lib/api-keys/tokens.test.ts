import assert from "node:assert/strict";
import { test } from "node:test";
import { API_SCOPES, decodeCursor, encodeCursor, generateApiKey, hasScope, hashKey, parseBearer, parseLimit, verifyKeyHash } from "./tokens";

test("generated key has the documented format, prefix and hash", () => {
  const { key, prefix, hash } = generateApiKey();
  assert.match(key, /^sk_live_[A-Za-z0-9_-]{43}$/);
  assert.equal(prefix.length, 8);
  assert.ok(key.startsWith("sk_live_" + prefix));
  assert.equal(hash, hashKey(key));
  assert.match(hash, /^[0-9a-f]{64}$/);
  assert.notEqual(generateApiKey().key, key);
});

test("verifyKeyHash accepts the right key and rejects others / malformed hashes", () => {
  const a = generateApiKey();
  const b = generateApiKey();
  assert.equal(verifyKeyHash(a.key, a.hash), true);
  assert.equal(verifyKeyHash(b.key, a.hash), false);
  assert.equal(verifyKeyHash(a.key, "zz"), false);
  assert.equal(verifyKeyHash(a.key, ""), false);
});

test("parseBearer accepts only well-formed keys", () => {
  const { key, prefix } = generateApiKey();
  assert.deepEqual(parseBearer(`Bearer ${key}`), { key, prefix });
  assert.deepEqual(parseBearer(`bearer   ${key}`), { key, prefix });
  for (const bad of [null, "", "Bearer", `Basic ${key}`, "Bearer sk_live_short", `Bearer ${key}x`, `Bearer ${key} extra`, "Bearer sk_test_" + key.slice(8)]) {
    assert.equal(parseBearer(bad), null, String(bad));
  }
});

test("scope checks are exact", () => {
  assert.equal(hasScope(["products:read"], "products:read"), true);
  assert.equal(hasScope(["products:read"], "orders:read"), false);
  assert.equal(hasScope([], "inventory:write"), false);
  assert.equal(hasScope(["products:*"], "products:read"), false);
  assert.equal(API_SCOPES.length, 5);
});

test("cursor round-trips and rejects junk; limit is clamped", () => {
  assert.equal(decodeCursor(encodeCursor("cm1abcdefghij")), "cm1abcdefghij");
  assert.equal(decodeCursor(null), null);
  assert.equal(decodeCursor("!!!"), "invalid");
  assert.equal(decodeCursor(encodeCursor("a'; DROP TABLE x;--")), "invalid");
  assert.equal(parseLimit("1000"), 100);
  assert.equal(parseLimit("0"), 50);
  assert.equal(parseLimit("abc"), 50);
  assert.equal(parseLimit("25"), 25);
});
