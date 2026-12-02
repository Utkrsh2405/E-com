import { test } from "node:test";
import assert from "node:assert/strict";
import { htmlHasToken, parseMetaToken, parseVerificationFile, verificationFileBody } from "./verify";

const TOKEN = "AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-aa";

test("bare token accepted and trimmed", () => {
  assert.deepEqual(parseMetaToken(`  ${TOKEN} \n`), { ok: true, value: TOKEN });
});
test("full meta tag, either attribute order and quote style", () => {
  assert.deepEqual(parseMetaToken(`<meta name="google-site-verification" content="${TOKEN}" />`), { ok: true, value: TOKEN });
  assert.deepEqual(parseMetaToken(`<meta content='${TOKEN}' name='google-site-verification'>`), { ok: true, value: TOKEN });
});
test("rejects bad tokens and unrelated tags", () => {
  for (const bad of ["", "short", "a".repeat(101), `${TOKEN}"><script>`, "has space has space has", `<meta name="viewport" content="${TOKEN}">`, `<script>x</script>`]) {
    assert.equal(parseMetaToken(bad).ok, false, bad);
  }
});
test("trailing markup never leaks into the token", () => {
  assert.deepEqual(parseMetaToken(`<meta name="google-site-verification" content="${TOKEN}"><script>x</script>`), { ok: true, value: TOKEN });
  assert.equal(parseMetaToken(`<meta name="google-site-verification" content="${TOKEN}<b>">`).ok, false);
});
test("verification file names", () => {
  assert.deepEqual(parseVerificationFile("google0123456789ABCDEF.html"), { ok: true, value: "google0123456789abcdef.html" });
  assert.deepEqual(parseVerificationFile("google-site-verification: google0123456789abcdef.html"), { ok: true, value: "google0123456789abcdef.html" });
  for (const bad of ["", "google.html", "googlezzzzzzzzzzzz.html", "../google0123456789abcdef.html", "google0123456789abcdef.html/x", "google0123456789abcdef.htm", "google0123456789abcdef.html\n<x>"]) {
    assert.equal(parseVerificationFile(bad).ok, false, bad);
  }
  assert.equal(verificationFileBody("google0123456789abcdef.html"), "google-site-verification: google0123456789abcdef.html");
});
test("htmlHasToken", () => {
  const html = `<html><head><meta charset="utf-8"><meta name="google-site-verification" content="${TOKEN}"></head></html>`;
  assert.equal(htmlHasToken(html, TOKEN), true);
  assert.equal(htmlHasToken(html, TOKEN.replace("A", "B")), false);
  assert.equal(htmlHasToken("<html></html>", TOKEN), false);
});
