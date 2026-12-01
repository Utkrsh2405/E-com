import { test } from "node:test";
import assert from "node:assert/strict";
import {
  AVAILABLE_METRIC_IDS,
  MAX_RANGE_DAYS,
  dateRangeError,
  dimensionError,
  isDimensionId,
  isMetricId,
  lastDaysRange,
  metricError,
} from "./catalog";
import { parseDefinition } from "./schema";

const base = {
  dateRange: { from: "2026-01-01", to: "2026-01-31" },
  metrics: ["gross_sales"],
  dimensions: ["date"],
};

test("whitelist rejects unknown metric and dimension", () => {
  assert.ok(metricError("revenue; DROP TABLE"));
  assert.ok(metricError("__proto__"));
  assert.ok(metricError("constructor"));
  assert.ok(dimensionError("toString"));
  assert.ok(dimensionError("o.id; --"));
  assert.equal(isMetricId("gross_sales"), true);
  assert.equal(isDimensionId("sku"), true);
  assert.equal(isMetricId("hasOwnProperty"), false);
});

test("unavailable metrics are rejected with explanation", () => {
  for (const m of ["sessions", "conversion_rate", "roas"]) {
    assert.match(metricError(m) ?? "", /unavailable - needs analytics warehouse/);
    assert.equal(AVAILABLE_METRIC_IDS.includes(m as never), false);
  }
});

test("date range limits", () => {
  assert.equal(dateRangeError("2026-01-01", "2026-01-01"), null);
  assert.equal(dateRangeError("2025-01-01", "2026-02-04"), null); // 400 days inclusive
  assert.ok(dateRangeError("2025-01-01", "2026-02-05")); // 401 days
  assert.ok(dateRangeError("2026-02-01", "2026-01-01"));
  assert.ok(dateRangeError("2026-02-30", "2026-03-01"));
  assert.ok(dateRangeError("not-a-date", "2026-03-01"));
  const r = lastDaysRange(MAX_RANGE_DAYS);
  assert.equal(dateRangeError(r.from, r.to), null);
});

test("definition schema", () => {
  assert.equal(parseDefinition(base).ok, true);
  assert.equal(parseDefinition({ ...base, metrics: ["bogus"] }).ok, false);
  assert.equal(parseDefinition({ ...base, metrics: ["roas"] }).ok, false);
  assert.equal(parseDefinition({ ...base, dimensions: ["bogus"] }).ok, false);
  assert.equal(parseDefinition({ ...base, dimensions: ["date", "sku", "state"] }).ok, false);
  assert.equal(parseDefinition({ ...base, dimensions: ["sku", "sku"] }).ok, false);
  assert.equal(parseDefinition({ ...base, metrics: [] }).ok, false);
  assert.equal(parseDefinition({ ...base, limit: 1001 }).ok, false);
  assert.equal(parseDefinition({ ...base, dateRange: { from: "2024-01-01", to: "2026-01-01" } }).ok, false);
  assert.equal(parseDefinition({ ...base, filters: { collectionSlugs: ["a b"] } }).ok, false);
  const ok = parseDefinition(base);
  assert.ok(ok.ok && ok.value.limit === 100 && ok.value.filters.excludeCancelled === true);
});
