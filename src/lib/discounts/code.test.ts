import test from "node:test";
import assert from "node:assert/strict";
import {
  CODE_RE, generateCode, generateGiftCardCode, generateUniqueCodes, keyspace, normalizeCode, normalizeGiftCardCode, validateGenOptions,
} from "./code";

test("normalizeCode trims, uppercases, strips spaces", () => {
  assert.equal(normalizeCode("  sum mer-10 "), "SUMMER-10");
  assert.ok(CODE_RE.test("SAVE10"));
  assert.ok(!CODE_RE.test("-BAD"));
  assert.ok(!CODE_RE.test("AB"));
  assert.ok(!CODE_RE.test("lower"));
});

test("pattern codes follow the pattern and avoid ambiguous chars", () => {
  for (let i = 0; i < 300; i++) {
    const c = generateCode({ pattern: "SUMMER-####-XXXX", safe: true });
    assert.match(c, /^SUMMER-[2-9]{4}-[A-HJKMNP-Z2-9]{4}$/);
    assert.ok(CODE_RE.test(c));
  }
});

test("prefix/suffix/length options", () => {
  const c = generateCode({ prefix: "vip-", suffix: "_x", length: 6, charset: "digits" });
  assert.match(c, /^VIP-[2-9]{6}_X$/);
});

test("validateGenOptions rejects tiny keyspaces and bad shapes", () => {
  assert.ok(validateGenOptions({ pattern: "ZZ##" }, 10));
  assert.ok(validateGenOptions({ pattern: "####" }, 5000));
  assert.equal(validateGenOptions({ length: 8 }, 5000), null);
  assert.ok(keyspace({ length: 8 }) > 1e11);
});

test("generateUniqueCodes yields exact count, unique, skipping taken", async () => {
  let s = 12345;
  const rng = (m: number) => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return (s >>> 8) % m; };
  const codes = await generateUniqueCodes(
    500,
    { length: 6, charset: "digits" },
    async (c) => new Set(c.filter((x) => x.endsWith("22"))),
    rng,
  );
  assert.equal(codes.length, 500);
  assert.equal(new Set(codes).size, 500);
  assert.ok(codes.every((c) => !c.endsWith("22")));
});

test("generateUniqueCodes with real rng across 5000 codes", async () => {
  const codes = await generateUniqueCodes(5000, { prefix: "BULK", length: 8 }, async () => new Set());
  assert.equal(new Set(codes).size, 5000);
  assert.ok(codes.every((c) => CODE_RE.test(c)));
});

test("gift card codes: format, alphabet, normalization", () => {
  for (let i = 0; i < 200; i++) {
    const c = generateGiftCardCode();
    assert.match(c, /^[A-HJKMNP-Z2-9]{4}(-[A-HJKMNP-Z2-9]{4}){3}$/);
    assert.equal(normalizeGiftCardCode(c.toLowerCase().replace(/-/g, " ")), c);
  }
  assert.equal(normalizeGiftCardCode("short"), null);
});
