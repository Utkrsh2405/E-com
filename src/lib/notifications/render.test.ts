import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_TEMPLATES, SAMPLE_VARS, TEMPLATE_NAMES, TEMPLATE_VARS, findUnknownTokens, renderDef, substitute, validateTemplate } from "./render";

test("escapes HTML in variable values (html) but not in text", () => {
  const r = renderDef("welcome", { subject: "Hi {{customer_name}}", body: "Hello {{customer_name}}" }, { customer_name: '<script>alert("x")</script>', store_name: "S" });
  assert.ok(!r.html.includes("<script>"));
  assert.ok(r.html.includes("&lt;script&gt;"));
  assert.ok(r.text.includes("<script>"));
});

test("escapes store name in layout", () => {
  const r = renderDef("welcome", DEFAULT_TEMPLATES.welcome, { ...SAMPLE_VARS, store_name: "<b>X</b>" });
  assert.ok(!r.html.includes("<b>X</b>"));
});

test("unknown tokens render empty and are reported by validation", () => {
  const r = renderDef("welcome", { subject: "a {{evil}} b", body: "x {{secret}} y" }, { evil: "no", secret: "no" });
  assert.equal(r.subject, "a  b");
  assert.ok(!r.text.includes("no"));
  assert.deepEqual(findUnknownTokens("{{store_name}} {{nope}} {{ nope }}", TEMPLATE_VARS.welcome), ["nope"]);
  assert.ok(validateTemplate("welcome", { subject: "s", body: "{{order_total}}" }).some((e) => e.includes("order_total")));
});

test("subject cannot contain CR/LF (header injection)", () => {
  const r = renderDef("welcome", { subject: "Hi {{customer_name}}", body: "b" }, { customer_name: "a\r\nBcc: evil@x.com" });
  assert.ok(!/[\r\n]/.test(r.subject));
});

test("values are not re-expanded", () => {
  const out = substitute("{{customer_name}}", { customer_name: "{{store_email}}", store_email: "leak" }, TEMPLATE_VARS.welcome, false);
  assert.equal(out, "{{store_email}}");
});

test("non-https URL variables are dropped", () => {
  const r = renderDef("order-confirmation", { subject: "s", body: "{{order_url}}" }, { order_url: "javascript:alert(1)" });
  assert.equal(r.text, "");
  const ok = renderDef("order-confirmation", { subject: "s", body: "{{order_url}}" }, { order_url: "https://a.example/o?a=1&b=2" });
  assert.ok(ok.html.includes('href="https://a.example/o?a=1&amp;b=2"'));
});

test("all default templates validate and render with sample data", () => {
  for (const n of TEMPLATE_NAMES) {
    assert.deepEqual(validateTemplate(n, DEFAULT_TEMPLATES[n]), [], n);
    const r = renderDef(n, DEFAULT_TEMPLATES[n], SAMPLE_VARS);
    assert.ok(r.subject.length > 0 && !r.subject.includes("{{"), n);
    assert.ok(!r.html.includes("{{"), n);
  }
});
