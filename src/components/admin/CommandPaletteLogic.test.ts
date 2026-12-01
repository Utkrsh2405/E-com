import assert from "node:assert/strict";
import { test } from "node:test";
import { fuzzyScore, isAdminHref, parseRecent, pushRecent, rank } from "./CommandPaletteLogic";

test("fuzzy: prefix beats substring beats subsequence; non-match is -1", () => {
  const pre = fuzzyScore("prod", "Products");
  const sub = fuzzyScore("duct", "Products");
  const seq = fuzzyScore("pds", "Products");
  assert.ok(pre > sub && sub > seq && seq > 0);
  assert.equal(fuzzyScore("xyz", "Products"), -1);
  assert.equal(fuzzyScore("", "anything"), 0);
});

test("rank orders by relevance, uses keywords, and respects the limit", () => {
  const items = [{ title: "Orders" }, { title: "Products", keywords: "catalog sku" }, { title: "Product reviews" }];
  assert.deepEqual(rank("prod", items).map((i) => i.title), ["Products", "Product reviews"]);
  assert.equal(rank("catalog", items)[0].title, "Products");
  assert.equal(rank("", items, 2).length, 2);
});

test("recent list dedupes, caps, and rejects unsafe hrefs", () => {
  let l = pushRecent([], { title: "A", href: "/admin/a" });
  l = pushRecent(l, { title: "B", href: "/admin/b" });
  l = pushRecent(l, { title: "A2", href: "/admin/a" });
  assert.deepEqual(l.map((r) => r.href), ["/admin/a", "/admin/b"]);
  assert.deepEqual(pushRecent(l, { title: "x", href: "javascript:alert(1)" }), l);
  for (let i = 0; i < 10; i++) l = pushRecent(l, { title: "t", href: `/admin/p${i}` });
  assert.equal(l.length, 6);
});

test("isAdminHref blocks external and malformed targets", () => {
  assert.ok(isAdminHref("/admin/products/abc123"));
  assert.ok(isAdminHref("/admin/orders?status=PAID"));
  for (const bad of ["//evil.com", "/admin//evil", "https://evil.com", "javascript:1", "/other", "/admin/<x>"]) assert.equal(isAdminHref(bad), false, bad);
});

test("parseRecent tolerates junk", () => {
  assert.deepEqual(parseRecent("not json"), []);
  assert.deepEqual(parseRecent(JSON.stringify([{ title: "a", href: "/admin/x" }, { title: 1 }, { title: "e", href: "https://e.com" }])), [{ title: "a", href: "/admin/x" }]);
});
