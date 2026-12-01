import test from "node:test";
import assert from "node:assert/strict";
import { decideSetup, signUnlockCookie, tokensMatch, verifyUnlockCookie } from "./guards";

test("tokensMatch", () => {
  assert.equal(tokensMatch("abc", "abc"), true);
  assert.equal(tokensMatch(" abc ", "abc"), true);
  assert.equal(tokensMatch("abd", "abc"), false);
  assert.equal(tokensMatch("", ""), false);
  assert.equal(tokensMatch("x", undefined), false);
  assert.equal(tokensMatch("abcd", "abc"), false);
});

test("cookie sign/verify", () => {
  const now = 1_000_000;
  const c = signUnlockCookie("secret", now);
  assert.equal(verifyUnlockCookie("secret", c, now + 1000), true);
  assert.equal(verifyUnlockCookie("other", c, now + 1000), false);
  assert.equal(verifyUnlockCookie("secret", c, now + 31 * 60_000), false); // expired
  assert.equal(verifyUnlockCookie("secret", c + "x", now), false);
  assert.equal(verifyUnlockCookie("secret", undefined, now), false);
  assert.equal(verifyUnlockCookie(undefined, c, now), false);
  assert.equal(verifyUnlockCookie("secret", signUnlockCookie("secret", now, 1800, "other"), now), false); // wrong step
  assert.equal(verifyUnlockCookie("secret", signUnlockCookie("secret", now, 999999), now), false); // overlong ttl
  assert.equal(verifyUnlockCookie("secret", "a.b.c", now), false);
});

test("decideSetup matrix", () => {
  const base = { adminExists: false, isProduction: true, tokenConfigured: true, authSecretSet: true, dbOk: true };
  assert.deepEqual(decideSetup(base), { status: "open", requireToken: true, warnNoToken: false });
  assert.equal(decideSetup({ ...base, adminExists: true }).status, "closed");
  assert.equal(decideSetup({ ...base, dbOk: false }).status, "db_error");
  assert.equal(decideSetup({ ...base, tokenConfigured: false }).status, "needs_token");
  assert.equal(decideSetup({ ...base, authSecretSet: false }).status, "needs_auth_secret");
  assert.deepEqual(decideSetup({ ...base, isProduction: false, tokenConfigured: false }), { status: "open", requireToken: false, warnNoToken: true });
  assert.equal(decideSetup({ ...base, adminExists: true, tokenConfigured: false }).status, "closed");
});
