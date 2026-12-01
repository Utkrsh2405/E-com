import test from "node:test";
import assert from "node:assert/strict";
import { canExpire, expiryCutoff } from "./expire-helpers";

test("expiryCutoff subtracts minutes and clamps bad input", () => {
  const now = new Date("2026-01-01T12:00:00Z");
  assert.equal(expiryCutoff(now, 60).toISOString(), "2026-01-01T11:00:00.000Z");
  assert.equal(expiryCutoff(now, 0).toISOString(), "2026-01-01T11:59:00.000Z");
  assert.equal(expiryCutoff(now, NaN).toISOString(), "2026-01-01T11:00:00.000Z");
});

test("canExpire only when every provider check is pending/failed", () => {
  assert.equal(canExpire([]), true);
  assert.equal(canExpire(["PENDING", "FAILED"]), true);
  assert.equal(canExpire(["CAPTURED"]), false);
  assert.equal(canExpire(["PENDING", "REFUNDED"]), false);
  assert.equal(canExpire(["ERROR"]), false);
});
