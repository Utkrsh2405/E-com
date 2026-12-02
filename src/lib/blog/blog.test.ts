import { test } from "node:test";
import assert from "node:assert/strict";
import { blogPostSchema, normalizeList } from "./schema";
import { autoExcerpt, buildArticleJsonLd, buildPostMetadata, extractHeadings, readingMinutes, seoScore, serpPreview } from "./seo";
import { effectiveStatus, isPubliclyVisible, publicWhere, resolvePublishedAt } from "./visibility";

const base = { title: "Hello", body: "Body", status: "DRAFT" };

test("schema: defaults and normalization", () => {
  const r = blogPostSchema.parse({ ...base, tags: "A, a, b ,, c", seoKeywords: ["Shoes", "shoes", " Run "] });
  assert.deepEqual(r.tags, ["A", "b", "c"]);
  assert.deepEqual(r.seoKeywords, ["shoes", "run"]);
  assert.equal(r.excerpt, null);
  assert.equal(r.noindex, false);
});

test("schema: limits and counts", () => {
  assert.equal(blogPostSchema.safeParse({ ...base, seoDescription: "x".repeat(400) }).success, false);
  assert.equal(blogPostSchema.safeParse({ ...base, tags: Array.from({ length: 16 }, (_, i) => `t${i}`) }).success, false);
  assert.equal(blogPostSchema.safeParse({ ...base, title: "" }).success, false);
});

test("schema: URL fields reject unsafe values", () => {
  assert.equal(blogPostSchema.safeParse({ ...base, featuredImage: "javascript:alert(1)" }).success, false);
  assert.equal(blogPostSchema.safeParse({ ...base, canonicalUrl: "//evil.com" }).success, false);
  assert.equal(blogPostSchema.safeParse({ ...base, ogImage: "mailto:a@b.co" }).success, false);
  assert.equal(blogPostSchema.safeParse({ ...base, featuredImage: "/uploads/a.png", featuredImageAlt: "a", canonicalUrl: "https://x.com/p" }).success, true);
  assert.equal(blogPostSchema.safeParse({ ...base, featuredImageAlt: "alt only" }).success, false);
});

test("schema: scheduled requires a future publishAt", () => {
  assert.equal(blogPostSchema.safeParse({ ...base, status: "SCHEDULED" }).success, false);
  assert.equal(blogPostSchema.safeParse({ ...base, status: "SCHEDULED", publishAt: "2000-01-01T00:00:00Z" }).success, false);
  assert.equal(blogPostSchema.safeParse({ ...base, status: "SCHEDULED", publishAt: new Date(Date.now() + 86_400_000).toISOString() }).success, true);
  assert.equal(blogPostSchema.safeParse({ ...base, status: "SCHEDULED", publishAt: "garbage" }).success, false);
});

test("normalizeList", () => {
  assert.deepEqual(normalizeList("a\nb, B"), ["a", "b"]);
  assert.deepEqual(normalizeList(undefined), []);
});

test("visibility rule", () => {
  const now = new Date("2026-06-01T00:00:00Z");
  const past = new Date("2026-05-01T00:00:00Z");
  const future = new Date("2026-07-01T00:00:00Z");
  assert.equal(isPubliclyVisible({ status: "PUBLISHED", publishedAt: past }, now), true);
  assert.equal(isPubliclyVisible({ status: "SCHEDULED", publishedAt: future }, now), false);
  assert.equal(isPubliclyVisible({ status: "SCHEDULED", publishedAt: past }, now), true);
  assert.equal(isPubliclyVisible({ status: "DRAFT", publishedAt: past }, now), false);
  assert.equal(isPubliclyVisible({ status: "PUBLISHED", publishedAt: null }, now), false);
  assert.equal(effectiveStatus({ status: "SCHEDULED", publishedAt: past }, now), "PUBLISHED");
  assert.equal(effectiveStatus({ status: "SCHEDULED", publishedAt: future }, now), "SCHEDULED");
  assert.deepEqual(publicWhere(now).status.in, ["PUBLISHED", "SCHEDULED"]);
  assert.equal(publicWhere(now).publishedAt.lte, now);
});

test("resolvePublishedAt", () => {
  const now = new Date("2026-06-01T00:00:00Z");
  const old = new Date("2026-01-01T00:00:00Z");
  const future = new Date("2026-09-01T00:00:00Z");
  assert.equal(resolvePublishedAt("PUBLISHED", undefined, old, now), old);
  assert.equal(resolvePublishedAt("PUBLISHED", undefined, null, now), now);
  assert.equal(resolvePublishedAt("PUBLISHED", undefined, future, now), now);
  assert.equal(resolvePublishedAt("SCHEDULED", future, old, now), future);
  assert.equal(resolvePublishedAt("DRAFT", undefined, old, now), old);
});

test("seo helpers: reading time, excerpt, headings", () => {
  assert.equal(readingMinutes(""), 1);
  assert.equal(readingMinutes("word ".repeat(441)), 3);
  assert.equal(autoExcerpt("Short **text**"), "Short text");
  const long = autoExcerpt("lorem ipsum ".repeat(50), 60);
  assert.ok(long.length <= 60 && long.endsWith("…"));
  const h = extractHeadings("# One\ntext\n## Two\n## Two\n#### skip");
  assert.deepEqual(h.map((x) => x.id), ["one", "two", "two-2"]);
  assert.equal(h[0].level, 2);
});

test("seoScore: weak vs strong post", () => {
  const weak = seoScore({ title: "Hi", slug: "hi", body: "tiny" });
  const strong = seoScore({
    title: "How to choose running shoes for trails",
    slug: "running-shoes-trails",
    body: `Running shoes matter. ${"More words here. ".repeat(100)}\n\n## Fit\ntext [shop](/products)\n\n## Grip\ntext`,
    excerpt: "A guide",
    featuredImage: "/a.png",
    featuredImageAlt: "shoes",
    seoDescription: "A practical guide to picking running shoes for trail runs, covering fit, grip, cushioning and price.",
    seoKeywords: ["running shoes"],
  });
  assert.ok(strong.score > weak.score);
  assert.ok(strong.score >= 90, String(strong.score));
  assert.ok(weak.score >= 0 && weak.score <= 100);
  assert.equal(weak.checks.find((c) => c.id === "title-length")?.status, "warn");
  assert.ok(strong.checks.every((c) => c.id && c.label && c.tip));
});

test("serp preview, metadata, json-ld", () => {
  const post = {
    title: "T",
    slug: "my-post",
    body: "Body text here.",
    publishedAt: new Date("2026-01-01T00:00:00Z"),
    featuredImage: "/img/a.png",
    seoKeywords: ["k"],
    noindex: true,
    canonicalUrl: null,
  };
  const s = serpPreview(post, "https://shop.example/");
  assert.equal(s.url, "shop.example/blog/my-post");
  const md = buildPostMetadata(post, "https://shop.example");
  assert.equal(md.alternates?.canonical, "https://shop.example/blog/my-post");
  assert.deepEqual(md.robots, { index: false, follow: false });
  assert.deepEqual(md.keywords, ["k"]);
  const ld = buildArticleJsonLd(post, "https://shop.example", "Shop");
  assert.equal(ld["@type"], "BlogPosting");
  assert.deepEqual(ld.image, ["https://shop.example/img/a.png"]);
});
