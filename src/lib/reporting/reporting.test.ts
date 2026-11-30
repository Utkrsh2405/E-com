import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addDays,
  bucketKey,
  bucketLabel,
  daysInclusive,
  effectiveGranularity,
  enumerateBuckets,
  hourLabel,
  istStartOfDay,
  istYmd,
  minusYear,
  parseYmd,
} from "./time";
import {
  alignByIndex,
  buildContext,
  compareRange,
  dashboardParamsSchema,
  detectPreset,
  paramsFromSearch,
  pctDelta,
  presetRange,
} from "./range";
import { buildCohortMatrix, buildHeatmap, cumulative, fillHours, maskEmail, pgDowToMonday } from "./aggregate";
import { csvCell, toCsv } from "./csv";

test("parseYmd rejects impossible dates", () => {
  assert.notEqual(parseYmd("2026-02-28"), null);
  assert.equal(parseYmd("2026-02-30"), null);
  assert.equal(parseYmd("2026-13-01"), null);
  assert.equal(parseYmd("2026-1-1"), null);
  assert.equal(parseYmd(42), null);
});

test("IST day boundaries", () => {
  assert.equal(istYmd(new Date("2026-11-29T18:29:59Z")), "2026-11-29");
  assert.equal(istYmd(new Date("2026-11-29T18:30:00Z")), "2026-11-30");
  assert.equal(istStartOfDay("2026-11-30").toISOString(), "2026-11-29T18:30:00.000Z");
});

test("bucketKey matches Postgres date_trunc semantics in IST", () => {
  const t = new Date("2026-11-29T18:45:00Z"); // 30 Nov 00:15 IST, a Monday
  assert.equal(bucketKey(t, "hour"), "2026-11-30T00");
  assert.equal(bucketKey(t, "day"), "2026-11-30");
  assert.equal(bucketKey(t, "week"), "2026-11-30");
  assert.equal(bucketKey(t, "month"), "2026-11-01");
  // Sunday 29 Nov IST belongs to the week starting Monday 23 Nov.
  assert.equal(bucketKey(new Date("2026-11-29T10:00:00Z"), "week"), "2026-11-23");
});

test("enumerateBuckets covers the range inclusively", () => {
  assert.deepEqual(enumerateBuckets("2026-11-01", "2026-11-03", "day"), ["2026-11-01", "2026-11-02", "2026-11-03"]);
  assert.equal(enumerateBuckets("2026-11-01", "2026-11-01", "hour").length, 24);
  assert.deepEqual(enumerateBuckets("2026-11-04", "2026-11-18", "week"), ["2026-11-02", "2026-11-09", "2026-11-16"]);
  assert.deepEqual(enumerateBuckets("2026-10-15", "2026-12-02", "month"), ["2026-10-01", "2026-11-01", "2026-12-01"]);
  assert.deepEqual(enumerateBuckets("2026-11-03", "2026-11-01", "day"), []);
});

test("effectiveGranularity coarsens unreadable combos", () => {
  assert.equal(effectiveGranularity(1, "auto"), "hour");
  assert.equal(effectiveGranularity(30, "auto"), "day");
  assert.equal(effectiveGranularity(150, "auto"), "week");
  assert.equal(effectiveGranularity(365, "auto"), "month");
  assert.equal(effectiveGranularity(90, "hour"), "day");
  assert.equal(effectiveGranularity(90, "week"), "week");
});

test("labels", () => {
  assert.equal(hourLabel(0), "12 AM");
  assert.equal(hourLabel(13), "1 PM");
  assert.equal(bucketLabel("2026-11-05", "day"), "5 Nov");
  assert.equal(bucketLabel("2026-11-01", "month"), "Nov 2026");
  assert.equal(bucketLabel("2026-11-05T14", "hour"), "5 Nov, 2 PM");
});

test("compare ranges", () => {
  assert.deepEqual(compareRange("2026-11-08", "2026-11-14", "previous"), { from: "2026-11-01", to: "2026-11-07" });
  assert.deepEqual(compareRange("2026-11-01", "2026-11-30", "previous"), { from: "2026-10-02", to: "2026-10-31" });
  assert.deepEqual(compareRange("2026-11-08", "2026-11-14", "year"), { from: "2025-11-08", to: "2025-11-14" });
  assert.equal(minusYear("2028-02-29"), "2027-02-28");
  assert.equal(compareRange("2026-11-08", "2026-11-14", "none"), null);
  assert.equal(daysInclusive("2026-11-01", "2026-11-30"), 30);
});

test("presets", () => {
  const today = "2026-11-29";
  assert.deepEqual(presetRange("7d", today), { from: "2026-11-23", to: today });
  assert.deepEqual(presetRange("yesterday", today), { from: "2026-11-28", to: "2026-11-28" });
  assert.deepEqual(presetRange("mtd", today), { from: "2026-11-01", to: today });
  assert.deepEqual(presetRange("lastmonth", today), { from: "2026-10-01", to: "2026-10-31" });
  assert.deepEqual(presetRange("lastmonth", "2026-01-15"), { from: "2025-12-01", to: "2025-12-31" });
  assert.equal(detectPreset("2026-11-23", today, today), "7d");
  assert.equal(detectPreset("2026-11-02", "2026-11-05", today), "custom");
});

test("params validation: range cap, order, defaults", () => {
  assert.equal(dashboardParamsSchema.safeParse({ from: "2026-01-01", to: "2027-03-01" }).success, false); // > 400d
  assert.equal(dashboardParamsSchema.safeParse({ from: "2026-02-01", to: "2026-01-01" }).success, false);
  assert.equal(dashboardParamsSchema.safeParse({ from: "x", to: "2026-01-01" }).success, false);
  assert.equal(dashboardParamsSchema.safeParse({ from: "2026-01-01", to: "2026-01-31", compare: "weird" }).success, false);
  const ok = dashboardParamsSchema.parse({ from: "2026-01-01", to: "2026-01-31" });
  assert.equal(ok.compare, "none");
  assert.equal(ok.granularity, "auto");
});

test("paramsFromSearch falls back safely on hostile input", () => {
  const today = "2026-11-29";
  const bad = paramsFromSearch({ from: "'; DROP TABLE", to: "2026-01-01", compare: "x", granularity: "y" }, today);
  assert.equal(bad.to, today);
  assert.equal(bad.compare, "none");
  assert.equal(bad.granularity, "auto");
  const p = paramsFromSearch({ range: "7d", compare: "year" }, today);
  assert.equal(p.from, "2026-11-23");
  assert.equal(p.compare, "year");
});

test("buildContext wires compare window and granularity", () => {
  const c = buildContext({ from: "2026-11-23", to: "2026-11-29", compare: "previous" });
  assert.equal(c.current.days, 7);
  assert.equal(c.compare?.from, "2026-11-16");
  assert.equal(c.granularity, "day");
  assert.equal(c.current.end.toISOString(), "2026-11-29T18:30:00.000Z");
});

test("pctDelta and alignment", () => {
  assert.equal(pctDelta(110, 100), 0.1);
  assert.equal(pctDelta(5, 0), null);
  assert.equal(pctDelta(5, null), null);
  assert.equal(pctDelta(50, 100), -0.5);
  assert.deepEqual(alignByIndex(4, [1, 2]), [1, 2, null, null]);
  assert.deepEqual(alignByIndex(1, [1, 2]), [1]);
});

test("heatmap aggregation", () => {
  const h = buildHeatmap([
    { dow: 0, hour: 10, orders: 3, revenue: 300 },
    { dow: 0, hour: 10, orders: 2, revenue: 200 },
    { dow: 6, hour: 23, orders: 4, revenue: 50 },
    { dow: 7, hour: 1, orders: 99, revenue: 99 }, // ignored
    { dow: 1, hour: 24, orders: 99, revenue: 99 }, // ignored
  ]);
  assert.equal(h.orders[0][10], 5);
  assert.equal(h.totalOrders, 9);
  assert.equal(h.totalRevenue, 550);
  assert.equal(h.maxOrders, 5);
  assert.deepEqual(h.peak, { dow: 0, hour: 10, orders: 5 });
  assert.equal(h.byHour.orders[23], 4);
  assert.equal(h.byWeekday.orders[0], 5);
  assert.equal(buildHeatmap([]).peak, null);
  assert.equal(pgDowToMonday(0), 6); // Sunday
  assert.equal(pgDowToMonday(1), 0); // Monday
});

test("cohort matrix leaves unobservable months null", () => {
  const m = buildCohortMatrix(
    [
      { cohort: "2026-09-01", offset: 0, customers: 10 },
      { cohort: "2026-09-01", offset: 1, customers: 4 },
      { cohort: "2026-10-01", offset: 0, customers: 20 },
    ],
    "2026-11-01",
    3,
  );
  assert.equal(m.cohorts.length, 2);
  const sep = m.cohorts[0];
  assert.equal(sep.size, 10);
  assert.equal(sep.retention[0], 1);
  assert.equal(sep.retention[1], 0.4);
  assert.equal(sep.retention[2], 0); // observable, nobody returned
  assert.equal(sep.retention[3], null); // Dec is in the future
  assert.equal(m.cohorts[1].retention[1], 0);
  assert.equal(m.cohorts[1].retention[2], null);
});

test("maskEmail never reveals the address", () => {
  assert.equal(maskEmail("priya.sharma@gmail.com"), "pr***@gm***.com");
  assert.equal(maskEmail("a@b.io"), "a***@b***.io");
  assert.equal(maskEmail("nonsense"), "***");
  assert.ok(!maskEmail("priya.sharma@gmail.com").includes("sharma"));
});

test("cumulative and fillHours", () => {
  assert.deepEqual(cumulative([1, 2, 3]), [1, 3, 6]);
  const f = fillHours([{ hour: 2, value: 5 }, { hour: 2, value: 1 }, { hour: 30, value: 9 }]);
  assert.equal(f.length, 24);
  assert.equal(f[2], 6);
});

test("csv neutralises formulas and quotes", () => {
  assert.equal(csvCell("=HYPERLINK(1)"), "'=HYPERLINK(1)");
  assert.equal(csvCell("a,b"), '"a,b"');
  assert.equal(csvCell('say "hi"'), '"say ""hi"""');
  assert.equal(csvCell(null), "");
  assert.equal(csvCell(Infinity), "0");
  assert.equal(toCsv(["a", "b"], [["x", 1]]), "a,b\r\nx,1\r\n");
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
});
