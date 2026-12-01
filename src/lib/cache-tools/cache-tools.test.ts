import assert from "node:assert/strict";
import { test } from "node:test";
import { normalizeNotFoundPath, normalizeReferrer } from "../seo/notfound-path";
import { levenshtein, suggestTarget } from "../seo/notfound-suggest";
import { appendCacheLog, parseCacheLog, CACHE_LOG_MAX } from "./log";
import { clearMemoryCaches, listCaches, registerCache } from "./registry";
import { CACHE_GROUPS, KNOWN_TAGS, groupById, isValidTag, validatePurgePath } from "./tags";

test("path purge validation", () => {
  assert.deepEqual(validatePurgePath("/products/a/"), { ok: true, path: "/products/a" });
  for (const bad of ["", "products/a", "//evil.com", "/a?x=1", "/a#b", "/a b", "/a\\b", "/admin", "/admin/users", "/api/x", "https://x.com/a", "/" + "a".repeat(250)]) {
    assert.equal(validatePurgePath(bad).ok, false, bad);
  }
});

test("tag validation allows only known or entity tags", () => {
  assert.ok(isValidTag("products"));
  assert.ok(isValidTag("setting:header-config"));
  assert.ok(isValidTag("product:my-slug"));
  assert.equal(isValidTag("evil"), false);
  assert.equal(isValidTag("product:"), false);
  assert.equal(isValidTag("product:a b"), false);
  assert.equal(isValidTag("product:" + "a".repeat(200)), false);
  assert.ok(KNOWN_TAGS.length > 10);
  assert.ok(groupById("products") && !groupById("nope"));
  for (const g of CACHE_GROUPS) assert.ok(g.tags.every(isValidTag), g.id);
});

test("cache log is capped, newest first, and parse is tolerant", () => {
  let l: ReturnType<typeof parseCacheLog> = [];
  for (let i = 0; i < 30; i++) l = appendCacheLog(l, { at: String(i), by: "u", action: "a", detail: "d" });
  assert.equal(l.length, CACHE_LOG_MAX);
  assert.equal(l[0].at, "29");
  assert.equal(parseCacheLog({ items: [{ at: "t", by: "u", action: "a", detail: "d" }, { at: 1 }, null] }).length, 1);
  assert.deepEqual(parseCacheLog("garbage"), []);
});

test("registry clears registered caches and isolates failures", async () => {
  const m = new Map([["a", 1]]);
  registerCache("test-ok", "OK", () => m.clear());
  registerCache("test-bad", "Bad", () => {
    throw new Error("boom");
  });
  assert.ok(listCaches().some((c) => c.id === "test-ok"));
  const res = await clearMemoryCaches(["test-ok", "test-bad"]);
  assert.equal(m.size, 0);
  assert.deepEqual(res.map((r) => r.ok).sort(), [false, true]);
  assert.throws(() => registerCache("Bad ID", "x", () => undefined));
});

test("404 path/referrer normalization", () => {
  assert.equal(normalizeNotFoundPath("/old-page/?utm=1#x"), "/old-page");
  assert.equal(normalizeNotFoundPath("/"), null);
  assert.equal(normalizeNotFoundPath("//evil.com"), null);
  assert.equal(normalizeNotFoundPath("/admin/users"), null);
  assert.equal(normalizeNotFoundPath("/api/x"), null);
  assert.equal(normalizeNotFoundPath("/_next/static/x.js"), null);
  assert.equal(normalizeNotFoundPath("/a b"), null);
  assert.equal(normalizeNotFoundPath("/a\u0000b"), null);
  assert.equal(normalizeNotFoundPath("/" + "a".repeat(250)), null);
  assert.equal(normalizeReferrer("https://google.com/search?q=secret#x"), "https://google.com/search");
  assert.equal(normalizeReferrer("javascript:alert(1)"), null);
  assert.equal(normalizeReferrer("not a url"), null);
  assert.equal(normalizeReferrer(undefined), null);
});

test("redirect suggestions use fuzzy last-segment matching", () => {
  assert.equal(levenshtein("kitten", "sitting"), 3);
  const c = ["/products/blue-shirt", "/collections/shoes", "/blog/hello"];
  assert.equal(suggestTarget("/product/blue-shrit", c), "/products/blue-shirt");
  assert.equal(suggestTarget("/old/completely-different", c), null);
  assert.equal(suggestTarget("/", c), null);
});
