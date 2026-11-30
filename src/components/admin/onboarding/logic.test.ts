import assert from "node:assert/strict";
import { test } from "node:test";
import { parseDismissed, progress } from "./logic";

test("progress computes counts and rounds the percentage", () => {
  assert.deepEqual(progress([{ done: true }, { done: false }, { done: false }]), { done: 1, total: 3, pct: 33 });
  assert.deepEqual(progress([]), { done: 0, total: 0, pct: 100 });
  assert.equal(progress([{ done: true }, { done: true }]).pct, 100);
});

test("parseDismissed only accepts an explicit true", () => {
  assert.equal(parseDismissed({ dismissed: true }), true);
  for (const v of [null, undefined, {}, { dismissed: "true" }, "x", 1]) assert.equal(parseDismissed(v), false);
});
