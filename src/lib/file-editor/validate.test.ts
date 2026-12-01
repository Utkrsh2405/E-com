import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkCss, validateContent } from "./validate";

describe("validateContent: ts/tsx", () => {
  it("accepts valid TSX", async () => {
    const r = await validateContent("src/components/a.tsx", "export default function A(){ return <div className='x'>{1+1}</div>; }\n");
    assert.equal(r.ok, true);
    assert.ok(r.warnings.length > 0);
  });
  it("accepts type-incorrect but syntactically valid code (semantic errors are not blocking)", async () => {
    const r = await validateContent("src/components/a.ts", "const x: number = 'nope'; export {x};");
    assert.equal(r.ok, true);
  });
  it("reports line/col for syntax errors", async () => {
    const r = await validateContent("src/components/a.tsx", "export default function A() {\n  return <div>;\n}\n");
    assert.equal(r.ok, false);
    assert.ok(r.errors.length > 0);
    assert.ok(r.errors[0].line >= 2);
    assert.ok(r.errors[0].col >= 1);
    assert.ok(r.errors[0].message.length > 0);
  });
  it("treats JSX as an error in .ts", async () => {
    const r = await validateContent("src/components/a.ts", "const a = <div/>;");
    assert.equal(r.ok, false);
  });
  it("detects unbalanced braces", async () => {
    const r = await validateContent("src/components/a.ts", "function f() {\n  if (1) {\n}\n");
    assert.equal(r.ok, false);
  });
});

describe("validateContent: json", () => {
  it("accepts and rejects", async () => {
    assert.equal((await validateContent("a.json", '{"a":[1,2]}')).ok, true);
    const bad = await validateContent("a.json", '{\n  "a": 1,\n}');
    assert.equal(bad.ok, false);
    assert.ok(bad.errors[0].line >= 1);
    assert.equal((await validateContent("a.json", "")).ok, false);
  });
});

describe("validateContent: css", () => {
  it("accepts valid css incl. comments, strings, urls, braces in strings", async () => {
    const css = `/* { not a brace */\n.a::after { content: "}"; background: url("a{b}.png"); }\n@media (min-width: 1px) { .b { color: red; } }\n`;
    assert.equal((await validateContent("a.css", css)).ok, true);
    assert.deepEqual(checkCss(css), []);
  });
  it("detects unbalanced braces", () => {
    assert.ok(checkCss(".a { color: red;").length > 0);
    assert.ok(checkCss(".a { color: red; } }").length > 0);
    assert.ok(checkCss(".a { color: red; )").length > 0);
  });
  it("detects unterminated comments and strings with positions", () => {
    const c = checkCss("a{}\n/* oops");
    assert.equal(c[0].line, 2);
    const s = checkCss('a { content: "abc;\n}');
    assert.ok(s.some((i) => i.message.includes("string")));
  });
  it("honors escaped quotes", () => {
    assert.deepEqual(checkCss('a { content: "a\\"b"; }'), []);
  });
});

describe("validateContent: others", () => {
  it("does not check md/txt/svg/html/js/mjs", async () => {
    for (const f of ["a.md", "a.txt", "a.svg", "a.html", "a.js", "a.mjs"]) assert.equal((await validateContent(f, "{{{ <<<")).ok, true);
  });
});
