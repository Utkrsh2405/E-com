import { test } from "node:test";
import assert from "node:assert/strict";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { BlockRenderer, BLOCK_TYPES, describeBlock, newBlock, parseBlockProps } from "./registry";
import { TEMPLATES, instantiateTemplate } from "./templates";
import { MAX_CHILDREN, countBlocks, flatten, type Block } from "./tree";
import { diffCustomCode } from "../../lib/pages/custom-code";
import { parseStoredBlocks, validateBlocks } from "../../lib/pages/schema";
import { DEFAULT_THEME, parseTheme, themeCss, validateTheme } from "../../lib/pages/theme-shared";

const ctx = { products: {} };
const html = (blocks: Block[]) => renderToStaticMarkup(createElement(BlockRenderer, { blocks, ctx }));
const leaf = (id: string, type = "Heading", props: Record<string, unknown> = {}): Block => ({ id, type, props });
const sec = (id: string, children: Block[] = [], props: Record<string, unknown> = {}): Block => ({ id, type: "Section", props, children });
const cc = (id: string, code = "<p>x</p>"): Block => ({ id, type: "CustomCode", props: { html: code, css: "", js: "" } });

test("every template validates and has fresh ids each build", () => {
  assert.ok(TEMPLATES.length >= 10);
  for (const t of TEMPLATES) {
    assert.ok(t.name && t.description && t.category, t.id);
    const a = t.build();
    const r = validateBlocks(a);
    assert.equal(r.ok, true, `${t.id}: ${r.ok ? "" : r.error}`);
    const b = t.build();
    const idsA = new Set(flatten(a).map((x) => x.id));
    assert.equal(idsA.size, countBlocks(a), `${t.id} ids unique`);
    for (const x of flatten(b)) assert.ok(!idsA.has(x.id), `${t.id} fresh ids`);
    assert.ok(html(a).length > 0, `${t.id} renders`);
  }
  assert.equal(instantiateTemplate("nope"), null);
});

test("every block type: newBlock validates, containers get children", () => {
  for (const t of BLOCK_TYPES) {
    const b = newBlock(t)!;
    const r = validateBlocks([b]);
    assert.equal(r.ok, true, `${t}: ${r.ok ? "" : r.error}`);
  }
  assert.deepEqual(newBlock("Section")!.children, []);
  assert.equal(newBlock("Heading")!.children, undefined);
});

test("nested validation: caps, types, duplicates", () => {
  assert.equal(validateBlocks([sec("b_1", [sec("b_2", [leaf("b_3")])])]).ok, true);
  assert.equal(validateBlocks([sec("b_1", [sec("b_2", [sec("b_3", [leaf("b_4")])])])]).ok, false); // depth 4
  assert.equal(validateBlocks([sec("b_1", Array.from({ length: MAX_CHILDREN + 1 }, (_, i) => leaf(`b_k${i}`)))]).ok, false);
  assert.equal(validateBlocks([sec("b_1", [leaf("b_1")])]).ok, false); // duplicate id across levels
  assert.equal(validateBlocks([{ ...leaf("b_1"), children: [leaf("b_2")] }]).ok, false); // leaf with children
  assert.equal(validateBlocks([sec("b_1", [leaf("b_2", "Nope")])]).ok, false);
  assert.equal(validateBlocks([sec("b_1", [leaf("b_2", "Heading", { level: "h9" })])]).ok, false);
  assert.equal(validateBlocks(Array.from({ length: 151 }, (_, i) => leaf(`b_${i}`, "Spacer"))).ok, false);
  assert.equal(validateBlocks(Array.from({ length: 150 }, (_, i) => leaf(`b_${i}`, "Spacer"))).ok, true);
  // 150 total counts nested blocks too
  const many = Array.from({ length: 13 }, (_, i) => sec(`b_s${i}`, Array.from({ length: 11 }, (_, j) => leaf(`b_s${i}_${j}`, "Spacer"))));
  assert.equal(countBlocks(many), 156);
  assert.equal(validateBlocks(many).ok, false);
  const out = validateBlocks([sec("b_1", [leaf("b_2", "Heading", { text: "Hi" })])]);
  assert.ok(out.ok && out.blocks[0].children?.[0].id === "b_2");
});

test("payload cap and custom code cap across the whole tree", () => {
  const big = Array.from({ length: 30 }, (_, i) => leaf(`b_r${i}`, "RichText", { content: "y".repeat(19000) }));
  assert.equal(validateBlocks(big).ok, false);
  const codes = (n: number) => [sec("b_a", Array.from({ length: n }, (_, i) => cc(`b_c${i}`)))];
  assert.equal(validateBlocks(codes(5)).ok, true);
  const six = validateBlocks([...codes(3), sec("b_b", [cc("b_c8"), cc("b_c9"), cc("b_c10")])]);
  assert.equal(six.ok, false);
});

test("diffCustomCode sees code nested in containers", () => {
  const stored = [sec("b_s", [cc("b_k1")])];
  assert.deepEqual(diffCustomCode(stored, [sec("b_s", [cc("b_k1")])]).changedIds, []);
  assert.deepEqual(diffCustomCode(stored, [sec("b_s", [cc("b_k1", "<b>changed</b>")])]).changedIds, ["b_k1"]);
  assert.deepEqual(diffCustomCode(stored, [sec("b_s", [sec("b_t", [cc("b_new")])])]).changedIds, ["b_new"]);
  // moving stored code to the top level (same id/code) is not a change
  assert.deepEqual(diffCustomCode(stored, [cc("b_k1")]).changedIds, []);
  assert.deepEqual(diffCustomCode([], [sec("b_s", [cc("b_k1")])]).changedIds, ["b_k1"]);
});

test("parseStoredBlocks: lenient, recursive, back-compat flat arrays", () => {
  const flat = [
    { id: "b_1", type: "HeroBanner", props: { heading: "Hi", imageUrl: "/a.png", ctaLabel: "Go", ctaHref: "/p" } },
    { id: "b_2", type: "ImageWithText", props: { imageUrl: "/a.png", imageAlt: "x", ctaLabel: "c", ctaHref: "/x", imagePosition: "right" } },
    { id: "b_3", type: "TestimonialGrid", props: { items: [{ quote: "q", author: "A" }] } },
    { id: "b_4", type: "Spacer", props: { height: 32, style: { paddingY: "lg", background: "#fff", textAlign: "center", width: "wide", hideOnMobile: true } } },
  ];
  const out = parseStoredBlocks(flat);
  assert.equal(out.length, 4);
  assert.equal(out[0].children, undefined);
  assert.ok(validateBlocks(flat).ok);
  const h = html(out);
  assert.match(h, /<section class="[^"]*py-0/); // hero legacyPad preserved
  assert.match(h, /Hi/);
  assert.match(h, /py-14/);
  assert.match(h, /max-md:hidden/);
  assert.match(h, /background-color:#fff/);
  const nested = parseStoredBlocks([
    sec("b_s", [leaf("b_h", "Heading", { text: "Nested" }), leaf("b_bad", "Nope"), leaf("b_s", "Heading")]),
    { id: "../evil", type: "Spacer", props: {} },
  ]);
  assert.equal(nested.length, 1);
  assert.deepEqual(nested[0].children?.map((c) => c.id), ["b_h"]);
});

test("renderer: nested children render inside the container with scoped css; hostile values are inert", () => {
  const tree = [
    sec(
      "b_outer",
      [leaf("b_h", "Heading", { text: "Hello <script>alert(1)</script>", level: "h3" }), leaf("b_t", "Text", { content: "Body" })],
      { layout: "columns", columns: 2, gap: 24, style: { spacing: { paddingTop: 32 }, background: { type: "color", color: "primary" }, animation: { type: "fade" } } },
    ),
  ];
  const h = html(tree);
  assert.match(h, /<h3[^>]*>Hello &lt;script&gt;/);
  assert.ok(!h.includes("<script>"));
  assert.match(h, /<style>\.b-b_outer\.b-b_outer\{/);
  assert.match(h, /class="b-b_outer-in"/);
  assert.match(h, /grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(h, /Body/);
  // empty container renders nothing publicly
  assert.equal(html([sec("b_e")]), "");
  // invalid stored props: block dropped
  assert.equal(html([leaf("b_x", "Heading", { level: "h9" })]), "");
});

test("new blocks: Image, Heading, Button, Divider, Video validation and rendering", () => {
  const ok = (t: string, p: unknown) => parseBlockProps(t, p) !== null;
  assert.ok(ok("Image", { image: { url: "/a.png" }, widthMode: "percent", width: 50, heightMode: "aspect", aspect: "21:9", focalPoint: { x: 10, y: 90 } }));
  assert.equal(ok("Image", { image: { url: "javascript:alert(1)" } }), false);
  assert.equal(ok("Image", { link: { href: "javascript:alert(1)" } }), false);
  assert.equal(ok("Image", { focalPoint: { x: 101, y: 0 } }), false);
  assert.equal(ok("Image", { aspect: "5:7" }), false);
  assert.equal(ok("Image", { width: 2001 }), false);
  assert.equal(ok("Button", { link: "javascript:alert(1)" }), false);
  assert.equal(ok("Button", { icon: "evil" }), false);
  assert.ok(ok("Button", { icon: "truck", buttonStyle: "ghost", size: "lg", fullWidth: true }));
  assert.equal(ok("Heading", { color: "red" }), false);
  assert.ok(ok("Heading", { color: "accent", level: "h1" }));
  assert.equal(ok("Divider", { thickness: 13 }), false);
  assert.equal(ok("Video", { src: "/uploads/a.mov" }), false);
  assert.equal(ok("Video", { src: "http://x.com/a.mp4" }), false);
  assert.equal(ok("Video", { src: "javascript:alert(1)//a.mp4" }), false);
  assert.ok(ok("Video", { src: "/uploads/a.webm", poster: "/uploads/p.jpg", autoplay: true, muted: true, loop: true }));
  const h = html([
    leaf("b_i", "Image", { image: { url: "/a.png", alt: "A" }, focalPoint: { x: 20, y: 30 }, aspect: "16:9", heightMode: "aspect", hoverZoom: true, caption: "Cap" }),
    leaf("b_b", "Button", { label: "Go", link: "/products", buttonStyle: "outline" }),
    leaf("b_v", "Video", { src: "/uploads/a.mp4", autoplay: true }),
    leaf("b_d", "Divider", { color: "muted", thickness: 3 }),
  ]);
  assert.match(h, /object-position:20% 30%/);
  assert.match(h, /aspect-ratio:16 \/ 9/);
  assert.match(h, /href="\/products"/);
  assert.match(h, /<video[^>]*src="\/uploads\/a\.mp4"/);
  assert.match(h, /border-top-color:var\(--theme-muted,#f5f5f5\)/);
  assert.equal(describeBlock({ type: "Button", props: { label: "Buy now" } }), "Buy now");
  assert.equal(describeBlock({ type: "Section", props: { label: "" } }), "Section");
});

test("Hero / ImageWithText / Gallery additive props keep defaults", () => {
  const hero = parseBlockProps("HeroBanner", { heading: "x" }) as unknown as { focalPoint: { x: number; y: number }; imageFit: string };
  assert.deepEqual(hero.focalPoint, { x: 50, y: 50 });
  assert.equal(hero.imageFit, "cover");
  assert.equal(parseBlockProps("ImageGallery", { aspect: "21:9" }) !== null, true);
  assert.equal(parseBlockProps("ImageGallery", { aspect: "5:7" }), null);
});

test("theme: validation, lenient parse, css output", () => {
  assert.equal(validateTheme({}).ok, true);
  assert.equal(validateTheme({ colors: { primary: "red" } }).ok, false);
  assert.equal(validateTheme({ radius: 25 }).ok, false);
  assert.equal(validateTheme({ containerWidth: 959 }).ok, false);
  assert.equal(validateTheme({ baseFontSize: 21 }).ok, false);
  assert.equal(validateTheme({ spacingScale: 79 }).ok, false);
  assert.equal(validateTheme({ buttonStyle: "blob" }).ok, false);
  assert.equal(validateTheme({ fonts: { heading: "Comic Sans; }" } }).ok, false);
  const t = parseTheme({ colors: { primary: "#112233", accent: "</style>" }, fonts: { heading: "georgia", body: "bogus" }, radius: 999, buttonStyle: "pill" });
  assert.equal(t.colors.primary, "#112233");
  assert.equal(t.colors.accent, DEFAULT_THEME.colors.accent);
  assert.equal(t.fonts.body, "inherit");
  assert.equal(t.radius, DEFAULT_THEME.radius);
  const css = themeCss(t);
  assert.match(css, /--theme-primary:#112233/);
  assert.match(css, /--theme-btn-radius:9999px/);
  assert.match(css, /--theme-font-heading:Georgia, Times New Roman, serif/);
  assert.match(css, /^[A-Za-z0-9\s.,:;{}()%#\-]*$/);
  assert.deepEqual(parseTheme(null), DEFAULT_THEME);
  assert.deepEqual(parseTheme([1, 2]), DEFAULT_THEME);
});

test("custom code gate: nested 3 deep is detected; moves between containers are unchanged", () => {
  const stored = [sec("b_a", [sec("b_b", [cc("b_k1")])]), sec("b_c", [])];
  // new code three levels deep (as a user without pages:code would try to add it)
  const deep = [sec("b_a", [sec("b_b", [cc("b_evil")])])];
  assert.equal(validateBlocks(deep).ok, true);
  assert.deepEqual(diffCustomCode([], deep).changedIds, ["b_evil"]);
  // moving existing code from one container into another unchanged is allowed
  const moved = [sec("b_a", [sec("b_b", [])]), sec("b_c", [cc("b_k1")])];
  assert.deepEqual(diffCustomCode(stored, moved).changedIds, []);
  // editing it while moving is a change
  assert.deepEqual(diffCustomCode(stored, [sec("b_c", [cc("b_k1", "<i>x</i>")])]).changedIds, ["b_k1"]);
  // hostile deep nesting is rejected before any recursion issue
  let t: Block = leaf("b_leaf");
  for (let i = 0; i < 5000; i++) t = sec(`b_d${i}`, [t]);
  assert.equal(validateBlocks([t]).ok, false);
});
