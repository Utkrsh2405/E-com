import test from "node:test";
import assert from "node:assert/strict";
import { parseTimeline, pushTimeline, refundedSoFar, TIMELINE_CAP } from "./timeline";

test("parseTimeline ignores garbage", () => {
  assert.deepEqual(parseTimeline("x"), []);
  assert.equal(parseTimeline([null, 1, { at: 1 }, { at: "t", text: "ok", type: "note" }]).length, 1);
});

test("pushTimeline caps length and keeps refund records", () => {
  let t: unknown = [{ at: "a", by: null, type: "refund", text: "r", amountPaise: 500, state: "done" }];
  for (let i = 0; i < TIMELINE_CAP + 20; i++) t = pushTimeline(t, { by: null, type: "note", text: `n${i}` });
  const list = parseTimeline(t);
  assert.equal(list.length, TIMELINE_CAP);
  assert.equal(refundedSoFar(list), 500);
  assert.equal(list.at(-1)?.text, `n${TIMELINE_CAP + 19}`);
});

test("pushTimeline truncates long text and normalises unknown type", () => {
  const l = pushTimeline([{ at: "a", text: "x", type: "bogus" }], { by: "u", type: "note", text: "y".repeat(900) });
  assert.equal(l[0].type, "edit");
  assert.equal(l[1].text.length, 500);
});

test("refundedSoFar sums pending and done", () => {
  assert.equal(
    refundedSoFar([
      { at: "a", by: null, type: "refund", text: "", amountPaise: 100, state: "pending" },
      { at: "b", by: null, type: "refund", text: "", amountPaise: 250, state: "done" },
      { at: "c", by: null, type: "note", text: "", amountPaise: 999 },
    ]),
    350,
  );
});
