import test from "node:test";
import assert from "node:assert/strict";
import { buildWhere, describeRule, ruleToSql, sanitizeRules } from "./segments";

const now = new Date("2026-06-30T00:00:00Z");

test("values are bound, never interpolated", () => {
  const sql = buildWhere([{ field: "tags", op: "has", value: "vip'; DROP TABLE \"Customer\";--" }], "o'brien%", now);
  assert.doesNotMatch(sql.sql, /DROP|o'brien/);
  assert.ok(sql.values.includes("vip'; drop table \"customer\";--"));
  assert.ok(sql.values.some((v) => typeof v === "string" && v.includes("o'brien\\%")));
});

test("numeric comparisons map to whitelisted operators", () => {
  const s = ruleToSql({ field: "spent", op: "gte", value: 500000 }, now)!;
  assert.ok(s.text.endsWith(">= $1"));
  assert.deepEqual(s.values, [500000]);
  assert.ok(ruleToSql({ field: "orders", op: "lt", value: 2 }, now)!.text.endsWith("< $1"));
});

test("last order windows and 'never'", () => {
  const within = ruleToSql({ field: "last_order_days", op: "within", value: 30 }, now)!;
  assert.equal((within.values[0] as Date).toISOString(), "2026-05-31T00:00:00.000Z");
  assert.match(ruleToSql({ field: "last_order_days", op: "older", value: 90 }, now)!.sql, /IS NULL OR/);
  assert.match(ruleToSql({ field: "last_order_days", op: "never", value: 0 }, now)!.sql, /last_order IS NULL/);
});

test("sanitizeRules drops unknown fields, bad ops and wrong value types", () => {
  const rules = sanitizeRules([
    { field: "spent", op: "gte", value: 100 },
    { field: "password", op: "eq", value: "x" },
    { field: "spent", op: "; DROP", value: 1 },
    { field: "spent", op: "gte", value: -5 },
    { field: "marketing", op: "is", value: "yes" },
    { field: "marketing", op: "is", value: true },
    { field: "tags", op: "has", value: "  " },
    "garbage",
  ]);
  assert.deepEqual(rules.map((r) => r.field), ["spent", "marketing"]);
});

test("empty rules produce TRUE; all rules AND-ed", () => {
  assert.equal(buildWhere([], "", now).sql, "TRUE");
  const w = buildWhere([{ field: "marketing", op: "is", value: true }, { field: "country", op: "eq", value: "in" }], "", now);
  assert.match(w.sql, / AND /);
  assert.ok(w.values.includes("IN"));
});

test("email domain escapes LIKE wildcards", () => {
  const s = ruleToSql({ field: "email_domain", op: "eq", value: "@ex_ample.com" }, now)!;
  assert.deepEqual(s.values, ["%@ex\\_ample.com"]);
});

test("describeRule is human readable", () => {
  assert.equal(describeRule({ field: "spent", op: "gte", value: 500000 }), "Total spent at least 5000.00");
  assert.equal(describeRule({ field: "marketing", op: "is", value: true }), "Marketing consent is yes");
});
