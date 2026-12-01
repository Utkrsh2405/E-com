import test from "node:test";
import assert from "node:assert/strict";
import { escapeHtml, inviteEmail, otpEmail, passwordChangedEmail, singleLine } from "./templates";

test("escapeHtml escapes all special characters", () => {
  assert.equal(escapeHtml(`<a href="x" onclick='y'>&</a>`), "&lt;a href=&quot;x&quot; onclick=&#39;y&#39;&gt;&amp;&lt;/a&gt;");
});

test("invite email escapes name and url, ignores non-http links", () => {
  const m = inviteEmail(`<script>alert(1)</script>`, `https://x.com/?a="b"&c=d`);
  assert.ok(!m.html!.includes("<script>"));
  assert.ok(m.html!.includes("&quot;b&quot;"));
  assert.ok(!inviteEmail("A", "javascript:alert(1)").html!.includes("javascript:"));
  assert.ok(!singleLine("a\r\nBcc: x").includes("\n"));
});

test("otp email contains only digits from the code and a text alternative", () => {
  const m = otpEmail("12<b>34", "LOGIN", 10);
  assert.ok(m.text.includes("1234"));
  assert.ok(!m.html!.includes("<b>"));
  assert.match(m.subject, /code/i);
  assert.ok(passwordChangedEmail().text.length > 10);
});
