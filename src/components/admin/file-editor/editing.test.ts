import test from "node:test";
import assert from "node:assert/strict";
import { backspaceEdit, enterEdit, lineColToPos, pairEdit, posToLineCol, tabEdit } from "./editing";
import { storefrontUrl } from "./language";
import { diffLines, diffStats } from "./diff";
import { highlightLines } from "./highlight";

const apply = (v: string, e: { start: number; end: number; text: string }) => v.slice(0, e.start) + e.text + v.slice(e.end);

test("tab inserts indent / indents block / outdents", () => {
  assert.equal(apply("ab", tabEdit("ab", 1, 1, false)!), "a  b");
  const v = "a\nb\nc";
  const e = tabEdit(v, 0, 3, false)!;
  assert.equal(apply(v, e), "  a\n  b\nc");
  const v2 = "  a\n  b";
  assert.equal(apply(v2, tabEdit(v2, 0, v2.length, true)!), "a\nb");
  assert.equal(apply("  x", tabEdit("  x", 3, 3, true)!), "x");
});

test("enter keeps indent and expands braces", () => {
  assert.equal(apply("  foo", enterEdit("  foo", 5, 5)), "  foo\n  ");
  const v = "{}";
  const e = enterEdit(v, 1, 1);
  assert.equal(apply(v, e), "{\n  \n}");
  assert.equal(e.selStart, 4);
});

test("pairing", () => {
  assert.deepEqual(pairEdit("", 0, 0, "(")?.text, "()");
  assert.equal(pairEdit("a", 1, 1, "'"), null);
  assert.equal(pairEdit("()", 1, 1, ")")?.text, "");
  assert.equal(pairEdit("abc", 0, 3, '"')?.text, '"abc"');
  assert.equal(pairEdit("x", 0, 0, "(" ), null);
  assert.equal(apply("()", backspaceEdit("()", 1, 1)!), "");
  assert.equal(backspaceEdit("(a)", 1, 1), null);
});

test("line/col conversion", () => {
  const v = "ab\ncde\nf";
  assert.deepEqual(posToLineCol(v, 4), { line: 2, col: 2 });
  assert.equal(lineColToPos(v, 2, 2), 4);
  assert.equal(lineColToPos(v, 99), v.length);
});

test("storefrontUrl maps routes", () => {
  assert.equal(storefrontUrl("src/app/(shop)/cart/page.tsx"), "/cart");
  assert.equal(storefrontUrl("src/app/(shop)/products/[slug]/page.tsx"), "/products");
  assert.equal(storefrontUrl("src/app/(home)/page.tsx"), "/");
  assert.equal(storefrontUrl("src/components/shop/Card.tsx"), "/");
  assert.equal(storefrontUrl("public/theme/a.css"), "/theme/a.css");
});

test("diffLines basic", () => {
  const r = diffLines("a\nb\nc", "a\nB\nc\nd");
  assert.deepEqual(diffStats(r), { add: 2, del: 1 });
  assert.equal(diffLines("x", "x").every((x) => x.type === "eq"), true);
});

test("highlight escapes html and splits multiline tokens", () => {
  const l = highlightLines("const a = '<b>'; /* x\ny */\nlet z", "ts");
  assert.equal(l.length, 3);
  assert.ok(!l[0].includes("<b>"));
  assert.ok(l[0].includes("&lt;b&gt;"));
  assert.ok(l[1].includes("fe-com"));
  assert.equal(highlightLines("<a>\n", "plain").length, 2);
  for (const lang of ["css", "json", "html", "md"] as const) assert.ok(highlightLines("a { b: 1 }\n# x\n<a href=\"x\">", lang).length === 3);
});
