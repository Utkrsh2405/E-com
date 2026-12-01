import assert from "node:assert/strict";
import { test } from "node:test";
import { initHistory, pushHistory, redoHistory, undoHistory } from "./history";

test("typing coalesces, steps do not", () => {
  let h = initHistory(0);
  h = pushHistory(h, 1, 1000); // first edit: new step (nothing to merge into)
  h = pushHistory(h, 2, 1100); // quick follow-up merges
  assert.equal(h.past.length, 1);
  h = pushHistory(h, 3, 1200, true); // explicit step
  assert.equal(h.past.length, 2);
  h = undoHistory(h);
  assert.equal(h.present, 2);
  h = undoHistory(h);
  assert.equal(h.present, 0);
  h = redoHistory(h);
  assert.equal(h.present, 2);
  h = pushHistory(h, 9, 99999);
  assert.equal(h.future.length, 0);
});

test("undo on empty is a no-op", () => {
  const h = initHistory("a");
  assert.equal(undoHistory(h), h);
  assert.equal(redoHistory(h), h);
});
