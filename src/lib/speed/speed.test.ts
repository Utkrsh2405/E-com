import assert from "node:assert/strict";
import { test } from "node:test";
import { isExcludedPath, normalizePagePath } from "./paths";
import { deviceFromUserAgent, vitalSchema } from "./payload";
import { parsePsi } from "./psi";
import { formatVital, parseRange, rateVital } from "./thresholds";

test("normalizePagePath hides tokens and order ids", () => {
  assert.equal(normalizePagePath("/checkout/recover/s3cr3tT0ken?x=1"), "/checkout/recover/[token]");
  assert.equal(normalizePagePath("/unsubscribe/abc.def.ghi"), "/unsubscribe/[token]");
  assert.equal(normalizePagePath("/checkout/success/cm1abc?token=zzz"), "/checkout/success/[orderId]");
  assert.equal(normalizePagePath("/checkout/confirm/cm1abc"), "/checkout/confirm/[orderId]");
  assert.equal(normalizePagePath("/account/orders/cm1abc"), "/account/orders/[id]");
});

test("normalizePagePath keeps public slugs and drops everything else", () => {
  assert.equal(normalizePagePath("/"), "/");
  assert.equal(normalizePagePath("/products/red-shirt/?utm_source=a#top"), "/products/red-shirt");
  assert.equal(normalizePagePath("/pages/about-us"), "/pages/about-us");
  assert.equal(normalizePagePath("/products/a@b.com"), "/products/[slug]");
  assert.equal(normalizePagePath("/reset/supersecret"), "/other");
  assert.equal(normalizePagePath("/a/b/c/d/e"), "/other");
  assert.equal(normalizePagePath("https://evil.example/x"), "/other");
});

test("admin and api paths are excluded", () => {
  for (const p of ["/admin", "/admin/speed", "/api/cart", "/admin-login"]) assert.equal(isExcludedPath(p), true, p);
  assert.equal(isExcludedPath("/products/admin"), false);
  assert.equal(isExcludedPath("/apis"), false);
});

test("vital ratings use the published boundaries", () => {
  assert.equal(rateVital("LCP", 2500), "good");
  assert.equal(rateVital("LCP", 2501), "needs-work");
  assert.equal(rateVital("LCP", 4001), "poor");
  assert.equal(rateVital("CLS", 0.1), "good");
  assert.equal(rateVital("CLS", 0.3), "poor");
  assert.equal(rateVital("INP", 500), "needs-work");
  assert.equal(formatVital("CLS", 0.05), "0.050");
  assert.equal(formatVital("FCP", 1500), "1.50 s");
  assert.equal(parseRange("24h"), "24h");
  assert.equal(parseRange("1y"), "7d");
});

test("vital payload validation", () => {
  assert.equal(vitalSchema.safeParse({ name: "LCP", value: 1200, path: "/" }).success, true);
  for (const bad of [
    { name: "FID", value: 1, path: "/" },
    { name: "LCP", value: -1, path: "/" },
    { name: "LCP", value: Infinity, path: "/" },
    { name: "LCP", value: "12", path: "/" },
    { name: "CLS", value: 101, path: "/" },
    { name: "LCP", value: 1, path: "x" },
    { name: "LCP", value: 1, path: "/", extra: true },
    null,
  ]) assert.equal(vitalSchema.safeParse(bad).success, false, JSON.stringify(bad));
  assert.equal(deviceFromUserAgent("Mozilla/5.0 (iPhone) Mobile/15E"), "mobile");
  assert.equal(deviceFromUserAgent("Mozilla/5.0 (Windows NT 10.0)"), "desktop");
});

test("parsePsi reads scores and rejects junk", () => {
  const r = parsePsi({ lighthouseResult: { categories: { performance: { score: 0.91 } }, audits: { "speed-index": { displayValue: "1.2 s" } } } });
  assert.deepEqual(r, { performance: 91, seo: null, metrics: [{ label: "Speed Index", value: "1.2 s" }] });
  assert.equal(parsePsi({ error: {} }), null);
  assert.equal(parsePsi(null), null);
});
