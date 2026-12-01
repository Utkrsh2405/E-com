import assert from "node:assert/strict";
import test from "node:test";
import { cropForAspect, dragCrop, fitWithin, rotatedSize, sourceToWork } from "./pipeline";

test("fitWithin never upscales and keeps aspect", () => {
  assert.deepEqual(fitWithin(4000, 2000, 1000, 1000), { w: 1000, h: 500 });
  assert.deepEqual(fitWithin(400, 200, 1000, 1000), { w: 400, h: 200 });
  assert.deepEqual(fitWithin(400, 200, 0, 0), { w: 400, h: 200 });
});

test("cropForAspect centers the largest box", () => {
  const r = cropForAspect(1000, 500, 1);
  assert.deepEqual(r, { x: 250, y: 0, w: 500, h: 500 });
});

test("dragCrop keeps the box inside the image", () => {
  const r = dragCrop({ x: 10, y: 10, w: 100, h: 100 }, "move", -500, 900, 400, 300, null);
  assert.equal(r.x, 0);
  assert.equal(r.y, 200);
  const s = dragCrop({ x: 10, y: 10, w: 100, h: 100 }, "se", 5000, 5000, 400, 300, null);
  assert.equal(s.x + s.w, 400);
  assert.equal(s.y + s.h, 300);
});

test("dragCrop keeps the ratio when locked", () => {
  const r = dragCrop({ x: 50, y: 50, w: 160, h: 90 }, "se", 40, 0, 1000, 1000, 16 / 9);
  assert.ok(Math.abs(r.w / r.h - 16 / 9) < 0.001);
});

test("rotation matrices map the source corner into the rotated frame", () => {
  const [a, b, c, d, e, f] = sourceToWork(200, 100, { rot: 1, flipH: false, flipV: false });
  // Source (0,0) top-left goes to the top-right of the 100x200 work image.
  assert.deepEqual([a * 0 + c * 0 + e, b * 0 + d * 0 + f], [100, 0]);
  assert.deepEqual(rotatedSize(200, 100, 1), { w: 100, h: 200 });
});
