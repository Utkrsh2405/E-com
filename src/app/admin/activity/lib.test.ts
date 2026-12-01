import assert from "node:assert/strict";
import { test } from "node:test";
import { buildWhere, csvCell, filterQuery, parseFilters, redact } from "./lib";

test("redact hides secret-like keys at any depth and leaves others", () => {
  const r = redact({ a: 1, apiToken: "x", nested: { Password: "p", ok: "y", list: [{ otpCode: "123456", n: 2 }] }, couponCode: "SAVE" }) as Record<string, unknown>;
  assert.equal(r.apiToken, "[redacted]");
  assert.equal(r.couponCode, "[redacted]");
  assert.equal(r.a, 1);
  const n = r.nested as { Password: string; ok: string; list: { otpCode: string; n: number }[] };
  assert.equal(n.Password, "[redacted]");
  assert.equal(n.ok, "y");
  assert.equal(n.list[0].otpCode, "[redacted]");
  assert.equal(n.list[0].n, 2);
});

test("redact does not mutate its input and survives deep nesting", () => {
  const input = { token: "t" };
  redact(input);
  assert.equal(input.token, "t");
  let deep: Record<string, unknown> = {};
  const root = deep;
  for (let i = 0; i < 20; i++) deep = deep.c = {};
  assert.doesNotThrow(() => redact(root));
});

test("csvCell escapes quotes/newlines and neutralises formulas", () => {
  assert.equal(csvCell('a"b'), '"a""b"');
  assert.equal(csvCell("x\ny"), '"x\ny"');
  assert.equal(csvCell("=HYPERLINK(1)"), "'=HYPERLINK(1)");
  assert.equal(csvCell("+1"), "'+1");
  assert.equal(csvCell(null), "");
});

test("parseFilters validates dates and trims", () => {
  const f = parseFilters({ q: "  hello ", from: "2025-01-02", to: "bad" });
  assert.equal(f.q, "hello");
  assert.ok(f.from instanceof Date);
  assert.equal(f.to, null);
});

test("buildWhere is empty without filters and filterQuery drops blanks", () => {
  assert.deepEqual(buildWhere(parseFilters({})), {});
  assert.equal(filterQuery({ q: "a", user: "" }, { page: "2" }), "q=a&page=2");
});
