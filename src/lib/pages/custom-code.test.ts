import { test } from "node:test";
import assert from "node:assert/strict";
import { codeDigest, diffCustomCode } from "./custom-code";
import { buildSrcDoc, CC_CSP } from "../../components/blocks/custom-code-doc";
import { describeBlock, parseBlockProps } from "../../components/blocks/registry";
import { validateBlocks } from "./schema";

const cc = (id: string, props: Record<string, unknown> = {}) => ({ id, type: "CustomCode", props: { html: "<p>a</p>", css: "", js: "", ...props } });
const other = (id: string) => ({ id, type: "Spacer", props: { height: 10 } });

test("diffCustomCode: new, changed, unchanged, other types", () => {
  const old = [cc("b_1"), other("b_2")];
  assert.deepEqual(diffCustomCode(old, [cc("b_1"), other("b_2")]).changedIds, []);
  assert.deepEqual(diffCustomCode(old, [cc("b_1", { js: "x()" })]).changedIds, ["b_1"]);
  assert.deepEqual(diffCustomCode(old, [cc("b_1"), cc("b_3")]).changedIds, ["b_3"]);
  assert.deepEqual(diffCustomCode([], []).changedIds, []);
  // a non-code block reusing the id of a stored code block is not a code change; a code block on a non-code id is new
  assert.deepEqual(diffCustomCode(old, [cc("b_2")]).changedIds, ["b_2"]);
});

test("diffCustomCode: reorder, restyle, relabel, delete are not changes; live+draft either match", () => {
  const live = [cc("b_1"), cc("b_2", { html: "<b>2</b>" })];
  const draft = [cc("b_1", { css: "p{color:red}" })];
  const next = [cc("b_2", { html: "<b>2</b>", label: "Hello", style: { paddingY: "lg" }, heightMode: "fixed" }), cc("b_1", { css: "p{color:red}" })];
  assert.deepEqual(diffCustomCode([...live, ...draft], next).changedIds, []);
  assert.deepEqual(diffCustomCode(live, [live[1]]).changedIds, []);
  // copying code to a new id is a change
  assert.deepEqual(diffCustomCode(live, [live[0], { ...live[0], id: "b_9" }]).changedIds, ["b_9"]);
});

test("diffCustomCode: html, css and js each count; non-string props are empty", () => {
  const old = [cc("b_1")];
  for (const k of ["html", "css", "js"]) assert.deepEqual(diffCustomCode(old, [cc("b_1", { [k]: "changed" })]).changedIds, ["b_1"], k);
  assert.deepEqual(diffCustomCode([{ id: "b_1", type: "CustomCode", props: {} }], [cc("b_1", { html: "" })]).changedIds, []);
});

test("codeDigest is a sha256 hex that depends on all three parts and boundaries", () => {
  const d = codeDigest(cc("b_1"));
  assert.match(d, /^[0-9a-f]{64}$/);
  assert.notEqual(d, codeDigest(cc("b_1", { js: "x" })));
  assert.notEqual(codeDigest(cc("b_1", { html: "a", css: "b" })), codeDigest(cc("b_1", { html: "ab", css: "" })));
  assert.ok(!d.includes("<p>"));
});

test("CustomCode schema: defaults, caps, height range", () => {
  const d = parseBlockProps("CustomCode", {}) as Record<string, unknown>;
  assert.equal(d.html, "");
  assert.equal(d.heightMode, "auto");
  assert.equal(d.height, 400);
  assert.ok(parseBlockProps("CustomCode", { html: "x".repeat(100_000), css: "x".repeat(50_000), js: "x".repeat(50_000) }));
  assert.equal(parseBlockProps("CustomCode", { html: "x".repeat(100_001) }), null);
  assert.equal(parseBlockProps("CustomCode", { css: "x".repeat(50_001) }), null);
  assert.equal(parseBlockProps("CustomCode", { js: "x".repeat(50_001) }), null);
  assert.equal(parseBlockProps("CustomCode", { height: 99 }), null);
  assert.equal(parseBlockProps("CustomCode", { height: 2001 }), null);
  assert.equal(parseBlockProps("CustomCode", { heightMode: "tall" }), null);
  assert.equal(parseBlockProps("CustomCode", { label: "x".repeat(61) }), null);
  // code is stored verbatim (not trimmed)
  assert.equal((parseBlockProps("CustomCode", { js: "  a  " }) as { js: string }).js, "  a  ");
});

test("at most 5 CustomCode blocks per page", () => {
  const mk = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `b_c${i}`, type: "CustomCode", props: { html: "x" } }));
  assert.equal(validateBlocks(mk(5)).ok, true);
  const r = validateBlocks(mk(6));
  assert.equal(r.ok, false);
  assert.match(r.ok ? "" : r.error, /Custom code #6: .*At most 5/);
});

test("describeBlock uses label or 'Custom code'", () => {
  assert.equal(describeBlock({ type: "CustomCode", props: {} }), "Custom code");
  assert.equal(describeBlock({ type: "CustomCode", props: { label: "  Promo  " } }), "Promo");
});

test("srcdoc: CSP meta is the first head element; wrapper order; reporter carries the id", () => {
  const doc = buildSrcDoc({ html: "<h1>x</h1>", css: "h1{color:red}", js: "console.log(1)", id: "abc123" });
  assert.ok(doc.startsWith("<!doctype html><html><head><meta http-equiv=\"Content-Security-Policy\""));
  assert.ok(doc.includes(CC_CSP));
  assert.ok(CC_CSP.includes("default-src 'none'") && CC_CSP.includes("base-uri 'none'") && CC_CSP.includes("form-action https:"));
  assert.ok(doc.indexOf("Content-Security-Policy") < doc.indexOf("h1{color:red}"));
  assert.ok(doc.indexOf("<h1>x</h1>") < doc.indexOf("console.log(1)"));
  assert.ok(doc.indexOf("cc-height") < doc.indexOf("h1{color:red}"));
  assert.ok(doc.includes('"abc123"'));
  assert.ok(doc.endsWith("</script></body></html>"));
  assert.ok(!buildSrcDoc({ html: "", css: "", js: "", id: "z" }).includes("<script></script>"));
});

test("iframe sandbox never grants same-origin or top navigation", async () => {
  const { readFileSync } = await import("node:fs");
  const src = readFileSync("src/components/blocks/custom-code.tsx", "utf8");
  const m = /const SANDBOX = "([^"]*)"/.exec(src);
  assert.ok(m);
  const flags = m![1].split(/\s+/);
  assert.ok(flags.includes("allow-scripts"));
  assert.ok(!flags.some((f) => f === "allow-same-origin" || f.startsWith("allow-top-navigation") || f === "allow-modals"));
  assert.equal((src.match(/sandbox=/g) ?? []).length, 1);
});
