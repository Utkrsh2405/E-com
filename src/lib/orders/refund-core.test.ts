import test from "node:test";
import assert from "node:assert/strict";
import { planRefund } from "./refund-core";

test("planRefund defaults to remaining and flags full", () => {
  assert.deepEqual(planRefund(1000, 0, null), { ok: true, amountPaise: 1000, full: true });
  assert.deepEqual(planRefund(1000, 400, null), { ok: true, amountPaise: 600, full: true });
});
test("planRefund partial", () => {
  assert.deepEqual(planRefund(1000, 0, 250), { ok: true, amountPaise: 250, full: false });
});
test("planRefund rejects over-refund, zero, fractional, and fully refunded", () => {
  for (const [t, a, r] of [[1000, 900, 200], [1000, 0, 0], [1000, 0, -5], [1000, 0, 10.5], [1000, 1000, null]] as const) {
    assert.equal(planRefund(t, a, r).ok, false);
  }
});
