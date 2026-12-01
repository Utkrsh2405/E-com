import test from "node:test";
import assert from "node:assert/strict";
import {
  RECOVERY_TTL_MS,
  generateRecoveryToken,
  isRecoverable,
  isWellFormedToken,
  itemsToCartLines,
  statusForConsent,
  tokensEqual,
} from "./abandoned-core";

const now = new Date("2026-06-15T00:00:00Z");
const tok = generateRecoveryToken();
const row = (over: Partial<{ status: string; lastActivityAt: Date; recoveryToken: string }> = {}) => ({
  status: "OPEN",
  lastActivityAt: new Date(now.getTime() - 1000),
  recoveryToken: tok,
  ...over,
});

test("tokens are 32 random bytes, url-safe, unique", () => {
  const a = generateRecoveryToken();
  const b = generateRecoveryToken();
  assert.notEqual(a, b);
  assert.equal(Buffer.from(a, "base64url").length, 32);
  assert.ok(isWellFormedToken(a));
});

test("malformed tokens are rejected before any lookup", () => {
  for (const bad of ["", "short", "a".repeat(44), "../../etc/passwd" + "a".repeat(30), "a".repeat(42) + "!", undefined, 5]) {
    assert.equal(isWellFormedToken(bad), false);
  }
});

test("tokensEqual is exact and length-safe", () => {
  assert.equal(tokensEqual(tok, tok), true);
  assert.equal(tokensEqual(tok, tok.slice(0, -1) + (tok.endsWith("A") ? "B" : "A")), false);
  assert.equal(tokensEqual(tok, tok + "x"), false);
});

test("IDOR: a different or guessed token never recovers someone else's cart", () => {
  const other = generateRecoveryToken();
  assert.equal(isRecoverable(row(), other, now), false);
  assert.equal(isRecoverable(null, tok, now), false);
});

test("recoverable only while OPEN/UNSUBSCRIBED and within 14 days", () => {
  assert.equal(isRecoverable(row(), tok, now), true);
  assert.equal(isRecoverable(row({ status: "UNSUBSCRIBED" }), tok, now), true);
  assert.equal(isRecoverable(row({ status: "RECOVERED" }), tok, now), false);
  assert.equal(isRecoverable(row({ status: "EXPIRED" }), tok, now), false);
  assert.equal(isRecoverable(row({ lastActivityAt: new Date(now.getTime() - RECOVERY_TTL_MS) }), tok, now), true);
  assert.equal(isRecoverable(row({ lastActivityAt: new Date(now.getTime() - RECOVERY_TTL_MS - 1) }), tok, now), false);
});

test("itemsToCartLines clamps, dedupes and rejects malformed JSON", () => {
  assert.deepEqual(itemsToCartLines([{ variantId: "a", quantity: 2 }, { variantId: "a", quantity: 3 }]), [{ v: "a", q: 5 }]);
  assert.deepEqual(itemsToCartLines([{ variantId: "a", quantity: 98 }, { variantId: "a", quantity: 5 }]), [{ v: "a", q: 99 }]);
  assert.deepEqual(itemsToCartLines("nope"), []);
  assert.deepEqual(itemsToCartLines([{ variantId: "a", quantity: -1 }]), []);
  assert.deepEqual(itemsToCartLines([{ variantId: "x".repeat(65), quantity: 1 }]), []);
  assert.deepEqual(itemsToCartLines(null), []);
});

test("consent maps to OPEN vs UNSUBSCRIBED so non-consenting rows are never mailed", () => {
  assert.equal(statusForConsent(true), "OPEN");
  assert.equal(statusForConsent(false), "UNSUBSCRIBED");
});
