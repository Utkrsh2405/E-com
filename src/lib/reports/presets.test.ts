import { test } from "node:test";
import assert from "node:assert/strict";
import { REPORT_PRESETS, PRESET_CATEGORIES, presetToDefinition } from "./presets";
import { parseDefinition } from "./schema";
import { buildQuery } from "./run";
import { buildChartSvg } from "./chart";

test("there are at least 50 presets with unique ids", () => {
  assert.ok(REPORT_PRESETS.length >= 50);
  assert.equal(new Set(REPORT_PRESETS.map((p) => p.id)).size, REPORT_PRESETS.length);
  const cats = new Set(PRESET_CATEGORIES.map((c) => c.id));
  for (const p of REPORT_PRESETS) assert.ok(cats.has(p.category), p.id);
});

test("every preset is a valid definition and builds SQL", () => {
  for (const p of REPORT_PRESETS) {
    const def = presetToDefinition(p);
    const r = parseDefinition(def);
    assert.ok(r.ok, `${p.id}: ${r.ok ? "" : r.error}`);
    assert.ok(buildQuery(def, 10));
  }
});

test("charts render for every chart type and escape labels", () => {
  const result = {
    columns: [
      { key: "date", label: "Day", kind: "dimension" as const, format: "date" as const, time: true },
      { key: "gross_sales", label: "Gross", kind: "metric" as const, format: "money" as const },
    ],
    rows: [
      { date: "2026-01-01", gross_sales: 1000 },
      { date: "2026-01-02", gross_sales: 3000 },
      { date: "<script>", gross_sales: 2000 },
    ],
    truncated: false,
    definition: presetToDefinition(REPORT_PRESETS[0]),
    generatedAt: "",
  };
  for (const t of ["auto", "line", "area", "bar", "hbar", "donut"] as const) {
    const svg = buildChartSvg(result, "gross_sales", t);
    assert.ok(svg && svg.startsWith("<svg"), t);
    assert.ok(!svg.includes("<script>"), t);
  }
});
