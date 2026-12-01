import assert from "node:assert/strict";
import test from "node:test";
import { contrastRatio, gradeContrast } from "./contrast";

test("black on white is 21:1", () => {
  assert.equal(Math.round((contrastRatio("#000", "#ffffff") ?? 0) * 10) / 10, 21);
});

test("identical colors are 1:1 and fail", () => {
  const r = contrastRatio("#4f46e5", "#4f46e5");
  assert.equal(r, 1);
  assert.equal(gradeContrast(r ?? 0), "Fail");
});

test("invalid input returns null", () => {
  assert.equal(contrastRatio("red", "#fff"), null);
});

test("grades", () => {
  assert.equal(gradeContrast(7.5), "AAA");
  assert.equal(gradeContrast(4.6), "AA");
  assert.equal(gradeContrast(3.2), "AA large");
});
