import { test } from "node:test";
import assert from "node:assert/strict";
import {
  PALETTE,
  areaPath,
  bandPositions,
  colorFor,
  heatLevel,
  labelIndices,
  linePath,
  linearScale,
  nearestIndex,
  niceTicks,
  seriesColor,
  stack,
} from "./scale";
import { compactIndian, formatAxis, formatDelta, formatInrPaise, formatPercent, formatValue } from "./format";

test("niceTicks produces round, covering ticks", () => {
  const t = niceTicks(0, 97, 5);
  assert.equal(t.min, 0);
  assert.ok(t.max >= 97);
  assert.deepEqual(t.ticks, [0, 20, 40, 60, 80, 100]);
  const u = niceTicks(0, 1, 4);
  assert.ok(u.ticks.length >= 3);
  assert.deepEqual(niceTicks(0, 0).ticks, [0, 1]);
  assert.deepEqual(niceTicks(NaN, 5).ticks, [0, 1]);
  const flat = niceTicks(50, 50);
  assert.ok(flat.min <= 50 && flat.max >= 50 && flat.ticks.length >= 2);
});

test("linearScale maps and handles degenerate domain", () => {
  const s = linearScale(0, 100, 0, 200);
  assert.equal(s(50), 100);
  const inv = linearScale(0, 100, 200, 0); // y axis
  assert.equal(inv(0), 200);
  assert.equal(linearScale(5, 5, 0, 10)(5), 5);
});

test("band positions and nearestIndex", () => {
  const { x, band } = bandPositions(4, 0, 400);
  assert.equal(band, 100);
  assert.equal(x(0), 50);
  assert.equal(nearestIndex(10, 0, 400, 4), 0);
  assert.equal(nearestIndex(399, 0, 400, 4), 3);
  assert.equal(nearestIndex(-50, 0, 400, 4), 0);
  assert.equal(nearestIndex(900, 0, 400, 4), 3);
  assert.equal(nearestIndex(5, 0, 400, 0), -1);
});

test("paths break on nulls and close areas", () => {
  assert.equal(linePath([], false), "");
  assert.equal(linePath([[0, 1], [10, 2]], false), "M0,1L10,2");
  const gap = linePath([[0, 1], [10, null], [20, 3]], false);
  assert.equal((gap.match(/M/g) ?? []).length, 2);
  assert.ok(areaPath([[0, 1], [10, 2]], 50, false).endsWith("Z"));
  const smooth = linePath([[0, 0], [10, 10], [20, 0]], true);
  assert.ok(smooth.includes("C"));
});

test("monotone smoothing never overshoots", () => {
  const d = linePath([[0, 0], [10, 0], [20, 10], [30, 10]], true);
  const ys = [...d.matchAll(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g)].map((m) => Number(m[2]));
  assert.ok(ys.every((y) => y >= -0.01 && y <= 10.01));
});

test("stack accumulates and clamps negatives", () => {
  const s = stack([[1, 2], [3, -4]]);
  assert.deepEqual(s[0], [[0, 1], [0, 2]]);
  assert.deepEqual(s[1], [[1, 4], [2, 2]]);
});

test("palette is unique, valid hex, deterministic", () => {
  assert.equal(new Set(PALETTE).size, PALETTE.length);
  assert.ok(PALETTE.every((c) => /^#[0-9A-Fa-f]{6}$/.test(c)));
  assert.equal(colorFor("google"), colorFor("google"));
  assert.ok(PALETTE.includes(colorFor("anything") as (typeof PALETTE)[number]));
  assert.equal(seriesColor(PALETTE.length), PALETTE[0]);
  assert.equal(seriesColor(-1), PALETTE[PALETTE.length - 1]);
});

test("heatLevel and labelIndices", () => {
  assert.equal(heatLevel(0, 10), 0);
  assert.equal(heatLevel(10, 10), 1);
  assert.equal(heatLevel(5, 0), 0);
  assert.ok(heatLevel(1, 100) > 0.01);
  assert.deepEqual(labelIndices(3, 5), [0, 1, 2]);
  assert.deepEqual(labelIndices(10, 5), [0, 2, 4, 6, 8]);
  assert.deepEqual(labelIndices(0, 5), []);
});

test("INR formatting from paise, compact Indian units", () => {
  assert.equal(formatInrPaise(12345600, true), "₹1.2L");
  assert.equal(formatInrPaise(250000000, true), "₹25L");
  assert.equal(formatInrPaise(1_500_000_000, true), "₹1.5Cr");
  assert.equal(formatInrPaise(1500000, true), "₹15K");
  assert.equal(formatInrPaise(150000, true), "₹1.5K");
  assert.equal(formatInrPaise(0, true), "₹0");
  assert.equal(formatInrPaise(-250000, true), "-₹2.5K");
  assert.match(formatInrPaise(12345600), /1,23,456/);
  assert.equal(formatInrPaise(NaN), "₹0");
  assert.equal(compactIndian(999), "999");
});

test("percent, delta, dispatch", () => {
  assert.equal(formatPercent(0.1234), "12.3%");
  assert.equal(formatPercent(0.5, 0), "50%");
  assert.equal(formatDelta(0.1), "+10%");
  assert.equal(formatDelta(-0.256), "-25.6%");
  assert.equal(formatDelta(null), "n/a");
  assert.equal(formatValue("pct", 0.25), "25%");
  assert.equal(formatValue("int", 1234567), "12,34,567");
  assert.equal(formatAxis("inr", 10000000), "₹1L");
});
