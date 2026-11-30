import { test } from "node:test";
import assert from "node:assert/strict";
import { BLOCK_TYPES, describeBlock, getBlockDefsByCategory, parseBlockProps } from "./registry";
import { validateBlocks } from "../../lib/pages/schema";

const ok = (type: string, props: unknown) => parseBlockProps(type, props) !== null;
const blk = (type: string, props: unknown) => [{ id: "b_test1", type, props }];

test("old-shape props still validate and migrate", () => {
  const hero = parseBlockProps("HeroBanner", {
    heading: "Hi", subheading: "s", imageUrl: "/a.png", ctaLabel: "Go", ctaHref: "/products", align: "left", size: "large",
  }) as unknown as { image: { url: string; alt: string }; ctas: { label: string }[]; height: string; side: string; link: { href: string }; items: { name: string }[] };
  assert.ok(hero);
  assert.equal(hero.image.url, "/a.png");
  assert.equal(hero.ctas[0].label, "Go");
  assert.equal(hero.height, "large");
  const it = parseBlockProps("ImageWithText", {
    imageUrl: "https://x.com/a.png", imageAlt: "alt", heading: "h", body: "b", ctaLabel: "c", ctaHref: "/x", imagePosition: "right",
  }) as unknown as { image: { url: string; alt: string }; ctas: { label: string }[]; height: string; side: string; link: { href: string }; items: { name: string }[] };
  assert.equal(it.side, "right");
  assert.equal(it.image.alt, "alt");
  assert.equal(it.link.href, "/x");
  const t = parseBlockProps("TestimonialGrid", { heading: "h", items: [{ quote: "q", author: "A", role: "r" }] }) as unknown as { image: { url: string; alt: string }; ctas: { label: string }[]; height: string; side: string; link: { href: string }; items: { name: string }[] };
  assert.equal(t.items[0].name, "A");
  assert.ok(ok("RichText", { content: "x", width: "wide" }));
  assert.ok(ok("Spacer", { height: 48 }));
  assert.ok(ok("ProductGrid", { heading: "h", collectionSlug: "a", limit: 8, columns: "4" }));
  assert.ok(ok("CollectionCarousel", { heading: "h", collectionSlug: "a", limit: 8 }));
  assert.ok(ok("VideoBanner", { heading: "", url: "" }));
  const v = validateBlocks(blk("HeroBanner", { heading: "x", imageUrl: "/a.png" }));
  assert.equal(v.ok, true);
});

test("every block parses its defaults and an empty object", () => {
  for (const t of BLOCK_TYPES) assert.ok(ok(t, {}), t);
});

test("bad hex colors rejected, good accepted", () => {
  for (const bad of ["red", "#12", "#gggggg", "#12345", "url(x)", "#fff;x"]) {
    assert.equal(ok("Spacer", { style: { background: bad } }), false, bad);
  }
  assert.ok(ok("Spacer", { style: { background: "#fff" } }));
  assert.ok(ok("Spacer", { style: { background: "#A1b2C3" } }));
  assert.ok(ok("Spacer", { style: { background: "dark", paddingY: "xl", width: "wide", anchorId: "faq-1" } }));
  assert.equal(ok("Spacer", { style: { anchorId: "1bad id" } }), false);
  assert.equal(ok("Spacer", { style: { paddingY: "huge" } }), false);
});

test("unsafe URLs rejected in image and link fields", () => {
  for (const bad of ["javascript:alert(1)", "data:text/html,x", "//evil.com/a.png", " JaVaScRiPt:1"]) {
    assert.equal(ok("HeroBanner", { image: { url: bad, alt: "" } }), false, bad);
    assert.equal(ok("CallToAction", { primary: { label: "x", href: bad } }), false, bad);
    assert.equal(ok("ImageGallery", { images: [{ url: bad }] }), false, bad);
    assert.equal(ok("ImageGallery", { images: [{ url: "/a.png", href: bad }] }), false, bad);
    assert.equal(ok("HeroBanner", { ctas: [{ label: "x", href: bad }] }), false, bad);
    assert.equal(ok("TestimonialGrid", { items: [{ quote: "q", avatar: { url: bad } }] }), false, bad);
    assert.equal(validateBlocks(blk("AnnouncementBar", { text: "t", link: { label: "l", href: bad } })).ok, false);
  }
  assert.ok(ok("CallToAction", { primary: { label: "x", href: "https://ok.com/a" } }));
});

test("items / list maximums enforced", () => {
  const t = (n: number) => ({ items: Array.from({ length: n }, () => ({ quote: "q" })) });
  assert.ok(ok("TestimonialGrid", t(12)));
  assert.equal(ok("TestimonialGrid", t(13)), false);
  assert.ok(ok("ImageGallery", { images: Array.from({ length: 12 }, () => ({ url: "/a.png" })) }));
  assert.equal(ok("ImageGallery", { images: Array.from({ length: 13 }, () => ({ url: "/a.png" })) }), false);
  assert.equal(ok("Columns", { items: [{ content: "a" }, { content: "b" }, { content: "c" }, { content: "d" }] }), false);
  assert.equal(ok("HeroBanner", { ctas: [{}, {}, {}] }), false);
  assert.equal(ok("TestimonialGrid", { items: [{ quote: "q", rating: 6 }] }), false);
  assert.equal(ok("FeatureGrid", { items: [{ icon: "evil", title: "t" }] }), false);
});

test("describeBlock and categories", () => {
  assert.equal(describeBlock({ type: "HeroBanner", props: { heading: "Big **sale**" } }), "Big sale");
  assert.equal(describeBlock({ type: "FAQ", props: { heading: "", items: [{ question: "Why?" }] } }), "Why?");
  assert.equal(describeBlock({ type: "Spacer", props: { height: 40 } }), "Spacer 40px");
  assert.equal(describeBlock({ type: "Nope", props: {} }), "Unknown (Nope)");
  const groups = getBlockDefsByCategory();
  assert.deepEqual(groups.map((g) => g.category), ["Hero", "Content", "Media", "Commerce", "Layout"]);
  assert.equal(groups.reduce((n, g) => n + g.blocks.length, 0), BLOCK_TYPES.length);
});
