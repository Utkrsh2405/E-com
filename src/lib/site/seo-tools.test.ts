import assert from "node:assert/strict";
import { test } from "node:test";
import { buildLlmsFullTxt, buildLlmsTxt, LLMS_MAX_BYTES, validateLlmsText, type LlmsInput } from "./llms";
import { buildEntries, chunk, escapeXml, isExcluded, layoutFor, matchesPattern, renderIndex, renderUrlset, resolveLoc, validateEntries, type RawEntry } from "./sitemap-build";
import { DEFAULT_SITEMAP_CONFIG, generateIndexNowKey, sitemapConfigSchema } from "./sitemap-config";

const BASE = "https://shop.example";
const raw: RawEntry[] = [
  { type: "home", path: "/", lastModified: null },
  { type: "products", path: "/products/a", lastModified: "2030-01-02T00:00:00.000Z", images: ["https://cdn.example/a.jpg"] },
  { type: "products", path: "/products/draft-b", lastModified: "2030-01-03T00:00:00.000Z" },
  { type: "collections", path: "/collections/c", lastModified: "2030-01-04T00:00:00.000Z" },
  { type: "blog", path: "/blog/p&q", lastModified: null },
];

test("wildcard matching has no regex pitfalls", () => {
  assert.equal(matchesPattern("/products/draft-b", "/products/draft-*"), true);
  assert.equal(matchesPattern("/products/a", "/products/draft-*"), false);
  assert.equal(matchesPattern("/a/b/c", "/a/*/c"), true);
  assert.equal(matchesPattern("/a/c", "/a/*/c"), false);
  assert.equal(matchesPattern("/x.y", "/x.y"), true);
  assert.equal(matchesPattern("/xzy", "/x.y"), false); // "." is literal
  assert.equal(matchesPattern("/" + "a".repeat(2000), "/*a*a*a*a*b"), false); // terminates quickly
  assert.equal(isExcluded("/blog/", ["/blog"]), true);
});

test("buildEntries applies includes, exclusions, extras, dedupe and lastmod source", () => {
  const cfg = { ...DEFAULT_SITEMAP_CONFIG, include: { ...DEFAULT_SITEMAP_CONFIG.include, collections: false }, excludePatterns: ["/products/draft-*"], extraUrls: [{ url: "/lookbook", changefreq: "monthly" as const, priority: 0.5 }, { url: "/products/a", changefreq: "daily" as const, priority: 1 }, { url: "https://evil.example/x", changefreq: "daily" as const, priority: 1 }] };
  const { entries, skipped } = buildEntries(raw, cfg, BASE);
  const locs = entries.map((e) => e.loc);
  assert.deepEqual(locs, [`${BASE}/`, `${BASE}/products/a`, `${BASE}/blog/p&q`, `${BASE}/lookbook`]);
  assert.ok(skipped.some((s) => s.reason.includes("duplicate")));
  assert.ok(skipped.some((s) => s.reason.includes("another host")));
  assert.equal(entries[1].lastmod, "2030-01-02T00:00:00.000Z");
  assert.equal(entries[1].images.length, 0); // image sitemap off
  const none = buildEntries(raw, { ...DEFAULT_SITEMAP_CONFIG, lastModSource: "none" }, BASE).entries;
  assert.ok(none.every((e) => e.lastmod === null));
  const img = buildEntries(raw, { ...DEFAULT_SITEMAP_CONFIG, imageSitemap: true }, BASE).entries.find((e) => e.loc.endsWith("/products/a"));
  assert.deepEqual(img?.images, ["https://cdn.example/a.jpg"]);
});

test("xml rendering escapes and is well-formed", () => {
  assert.equal(escapeXml(`<a href="x">&'`), "&lt;a href=&quot;x&quot;&gt;&amp;&apos;");
  const { entries } = buildEntries(raw, { ...DEFAULT_SITEMAP_CONFIG, imageSitemap: true }, BASE);
  const xml = renderUrlset(entries, true);
  assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
  assert.ok(xml.includes("<loc>https://shop.example/blog/p&amp;q</loc>"));
  assert.ok(xml.includes("<image:loc>https://cdn.example/a.jpg</image:loc>"));
  assert.ok(!xml.includes("p&q<"));
  assert.ok(renderIndex([{ loc: `${BASE}/sitemaps/1.xml`, lastmod: null }]).includes("<sitemapindex"));
});

test("splitting, layout and validation", () => {
  assert.deepEqual(chunk([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
  assert.deepEqual(layoutFor(5000, 5000), { mode: "single", chunks: 1, total: 5000, overLimit: false });
  assert.equal(layoutFor(5001, 5000).mode, "index");
  assert.equal(layoutFor(12001, 5000).chunks, 3);
  assert.ok(validateEntries([], 5000).length > 0);
  assert.equal(resolveLoc(BASE, "https://shop.example/x"), "https://shop.example/x");
  assert.equal(resolveLoc(BASE, "https://other.example/x"), null);
});

test("sitemap config validation", () => {
  assert.ok(sitemapConfigSchema.safeParse(DEFAULT_SITEMAP_CONFIG).success);
  const bad = (p: object) => sitemapConfigSchema.safeParse({ ...DEFAULT_SITEMAP_CONFIG, ...p }).success;
  assert.equal(bad({ excludePatterns: ["no-slash"] }), false);
  assert.equal(bad({ excludePatterns: ["/a/*/*/*/*/*/*"] }), false);
  assert.equal(bad({ extraUrls: [{ url: "javascript:1", changefreq: "daily", priority: 1 }] }), false);
  assert.equal(bad({ splitSize: 60000 }), false);
  assert.equal(bad({ indexNow: { key: "short", lastSubmittedAt: null, lastStatus: "" } }), false);
  assert.equal(bad({ indexNow: { key: "abcdef0123456789", lastSubmittedAt: null, lastStatus: "" } }), true);
  assert.match(generateIndexNowKey(), /^[0-9a-f]{32}$/);
});

const input: LlmsInput = {
  name: "Acme [Store]",
  summary: "We sell\nthings.",
  siteUrl: BASE + "/",
  collections: [{ title: "Shirts", slug: "shirts" }],
  products: [{ title: "Blue Shirt", slug: "blue shirt", description: "A very\nblue shirt.", price: "From Rs 499" }],
  policies: [{ title: "Refund policy", path: "/pages/refund-policy" }],
  blog: [{ title: "Hello", slug: "hello" }],
};

test("llms.txt follows llmstxt.org structure", () => {
  const t = buildLlmsTxt(input);
  const lines = t.split("\n");
  assert.equal(lines[0], "# Acme [Store]");
  assert.equal(lines[2], "> We sell things.");
  assert.ok(t.includes("## Collections"));
  assert.ok(t.includes("- [Shirts](https://shop.example/collections/shirts)"));
  assert.ok(t.includes("(https://shop.example/products/blue%20shirt): From Rs 499 - A very blue shirt."));
  assert.ok(t.includes("## Optional"));
  assert.ok(t.endsWith("\n") && !t.endsWith("\n\n"));
  assert.deepEqual(validateLlmsText(t), []);
});

test("llms-full includes product details and respects the size cap", () => {
  const t = buildLlmsFullTxt(input);
  assert.ok(t.includes("### Blue Shirt"));
  assert.ok(t.includes("Price: From Rs 499"));
  const huge: LlmsInput = { ...input, products: Array.from({ length: 5000 }, (_, i) => ({ title: `P${i}`, slug: `p${i}`, description: "x".repeat(600) })) };
  assert.ok(new TextEncoder().encode(buildLlmsFullTxt(huge)).length <= LLMS_MAX_BYTES);
});

test("llms validation catches bad text", () => {
  assert.ok(validateLlmsText("no heading\n").length > 0);
  assert.ok(validateLlmsText("# T\u0000x").length > 0);
  assert.ok(validateLlmsText("# T \uD800 x").length > 0);
  assert.ok(validateLlmsText("# T\n" + "a".repeat(LLMS_MAX_BYTES)).some((e) => e.startsWith("Too large")));
  assert.deepEqual(validateLlmsText("# Fine \u{1F600}\n"), []);
});
