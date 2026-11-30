import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_ID_RULES, counterToPidNumber, formatPid, generateSku, makeUnique, parseIdRules, unknownTokens, validateRules } from "./rules";

const rule = DEFAULT_ID_RULES.sku;

test("default SKU rule renders tokens", () => {
  assert.equal(generateSku(rule, { title: "Cotton Shirt", vendor: "Acme Co", options: ["M", "Black"], seq: 7 }), "ACM-COTT-M-BLA-0007");
});
test("empty segments are dropped with their separator", () => {
  assert.equal(generateSku(rule, { title: "Mug", vendor: null, options: [], seq: 12 }), "MUG-0012");
});
test("stripAmbiguous removes I/O/L from vendor and title but not options", () => {
  const s = generateSku({ ...rule, stripAmbiguous: true }, { title: "Lilo Oil", vendor: "Olli", options: ["L"], seq: 1 });
  assert.equal(s, "L-0001"); // vendor/title fully stripped, option "L" kept, no leading separator
  const t = generateSku({ ...rule, stripAmbiguous: true }, { title: "Pillow", vendor: "Acme", options: [], seq: 2 });
  assert.equal(t, "ACM-PW-0002");
});
test("lowercase kept when uppercase=false; symbols stripped", () => {
  assert.equal(
    generateSku({ pattern: "{TITLE5}-{SEQ3}", separator: "-", uppercase: false, stripAmbiguous: false }, { title: "a&b c!d", options: [], seq: 5 }),
    "abcd-005",
  );
});
test("RANDOM uses safe alphabet and injected rng", () => {
  const base = { pattern: "{RANDOM6}", separator: "", uppercase: true, stripAmbiguous: false };
  assert.equal(generateSku(base, { title: "x", options: [], seq: 1 }, () => 0), "AAAAAA");
  const r = generateSku({ ...base, pattern: "{RANDOM40}" }, { title: "x", options: [], seq: 1 });
  assert.ok(!/[0OIL1]/.test(r));
});
test("unicode titles are normalized", () => {
  assert.equal(generateSku({ ...rule, pattern: "{TITLE4}" }, { title: "Café Noir", options: [], seq: 1 }), "CAFE");
});
test("makeUnique appends counter", () => {
  const taken = new Set(["A-1", "A-1-2"]);
  assert.equal(makeUnique("A-1", (s) => taken.has(s)), "A-1-3");
  assert.equal(makeUnique("B", () => false), "B");
});
test("PID formatting and start offset", () => {
  const r = { prefix: "PID-", padding: 6, start: 1000 };
  assert.equal(formatPid(r, counterToPidNumber(r, 1)), "PID-001000");
  assert.equal(formatPid({ prefix: "", padding: 3, start: 1 }, 12345), "12345");
});
test("validateRules rejects unknown tokens and bad separators", () => {
  assert.equal(validateRules({ ...DEFAULT_ID_RULES, sku: { ...rule, pattern: "{FOO}-{SEQ4}" } }).ok, false);
  assert.equal(validateRules({ ...DEFAULT_ID_RULES, sku: { ...rule, separator: "$" } }).ok, false);
  assert.equal(validateRules(DEFAULT_ID_RULES).ok, true);
  assert.deepEqual(unknownTokens("{VENDOR3}{X}"), ["{X}"]);
});
test("parseIdRules falls back per section", () => {
  const r = parseIdRules({ sku: { nope: 1 }, pid: { prefix: "P-", padding: 4, start: 5 } });
  assert.deepEqual(r.sku, DEFAULT_ID_RULES.sku);
  assert.equal(r.pid.prefix, "P-");
  assert.deepEqual(parseIdRules(null), DEFAULT_ID_RULES);
});
