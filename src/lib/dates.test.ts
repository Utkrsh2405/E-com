import { test } from "node:test";
import assert from "node:assert/strict";
import { formatDay } from "./dates";

test("formatDay uses the store's day, not the UTC day", () => {
  assert.equal(formatDay(new Date("2026-12-24T10:00:00Z")), "24 Dec 2026");
  assert.equal(formatDay(new Date("2026-12-24T21:34:00Z")), "25 Dec 2026"); // 03:04 the next morning in India
});
