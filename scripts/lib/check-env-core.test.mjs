import test from "node:test";
import assert from "node:assert/strict";
import { evaluateEnv, generateSecrets, isKey32, missingRequired } from "./check-env-core.mjs";

test("generated secrets are valid", () => {
  const s = generateSecrets();
  assert.ok(isKey32(s.ENCRYPTION_KEY));
  assert.ok(s.AUTH_SECRET.length >= 16);
});
test("missing required detected", () => {
  assert.ok(missingRequired(evaluateEnv({})).length >= 4);
  const ok = { DATABASE_URL: "x", AUTH_SECRET: "a".repeat(20), ENCRYPTION_KEY: generateSecrets().ENCRYPTION_KEY, VERCEL_URL: "a", BLOB_READ_WRITE_TOKEN: "t" };
  assert.equal(missingRequired(evaluateEnv(ok)).length, 0);
  assert.ok(evaluateEnv({ KV_REST_API_URL: "u", KV_REST_API_TOKEN: "t" }).find((i) => i.name.startsWith("Redis")).ok);
});
