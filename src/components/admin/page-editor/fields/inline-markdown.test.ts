import assert from "node:assert/strict";
import { test } from "node:test";
import { applyMarkdown } from "./inline-markdown";

test("bold wraps the selection or inserts a placeholder", () => {
  assert.deepEqual(applyMarkdown("bold", "hello world", 0, 5), { text: "**hello** world", start: 2, end: 7 });
  assert.equal(applyMarkdown("italic", "", 0, 0)?.text, "*italic text*");
});

test("link selects the address", () => {
  const r = applyMarkdown("link", "see shop", 4, 8)!;
  assert.equal(r.text, "see [shop](https://)");
  assert.equal(r.text.slice(r.start, r.end), "https://");
});

test("bullet prefixes every selected line", () => {
  assert.equal(applyMarkdown("bullet", "a\nb\nc", 0, 3)?.text, "- a\n- b\nc");
});

test("respects the maximum length", () => {
  assert.equal(applyMarkdown("bold", "abcd", 0, 4, 5), null);
});
