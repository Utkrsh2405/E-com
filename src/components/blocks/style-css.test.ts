import { test } from "node:test";
import assert from "node:assert/strict";
import { buildBlockStyles, blockClass, cssSafeUrl, legacyStyleClasses, resolveColor, type InnerLayout } from "./style-css";
import { parseBlockProps } from "./registry";
import { styleSchema } from "./shared";

const SAFE_CSS = /^[A-Za-z0-9\s._#,:;(){}%@!\-\[\]=*]*$/;
const inner: InnerLayout = { kind: "columns", columns: 3, gap: 20, alignItems: "stretch", justify: "start", direction: "column", wrap: false, equalHeight: true, minItemWidth: 240 };

test("spacing, border, shadow, opacity, size map to scoped rules", () => {
  const style = styleSchema.parse({
    spacing: { paddingTop: 40, paddingBottom: 20, marginTop: -10 },
    border: { width: 2, style: "dashed", color: "#123456", radius: 12 },
    shadow: "md",
    opacity: 80,
    minHeight: 300,
    maxWidth: 800,
    verticalAlign: "center",
  });
  const r = buildBlockStyles("b_abc123", style);
  assert.equal(r.className, "b-b_abc123");
  assert.match(r.css, /\.b-b_abc123\.b-b_abc123\{/);
  assert.match(r.css, /padding-top:calc\(40px \* var\(--theme-space,1\)\)/);
  assert.match(r.css, /margin-top:calc\(-10px/);
  assert.match(r.css, /border:2px dashed #123456/);
  assert.match(r.css, /border-radius:12px/);
  assert.match(r.css, /box-shadow:0 4px 12px/);
  assert.match(r.css, /opacity:0\.8/);
  assert.match(r.css, /min-height:300px/);
  assert.match(r.css, /max-width:800px/);
  assert.match(r.css, /justify-content:center/);
  assert.match(r.css, SAFE_CSS);
});

test("responsive overrides emit tablet and mobile media queries", () => {
  const style = styleSchema.parse({
    responsive: {
      tablet: { spacing: { paddingTop: 20 }, textAlign: "center", columns: 2 },
      mobile: { hide: true, fontScale: 90, gap: 8, columns: 1 },
    },
  });
  const r = buildBlockStyles("b_x", style, inner);
  assert.match(r.css, /@media \(max-width:1023px\)\{/);
  assert.match(r.css, /@media \(max-width:639px\)\{/);
  assert.match(r.css, /display:none!important/);
  assert.match(r.css, /font-size:90%/);
  assert.match(r.css, /.b-b_x-in\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)\}/);
  assert.match(r.css, SAFE_CSS);
});

test("container inner layout: columns collapse on mobile by default", () => {
  const r = buildBlockStyles("b_x", undefined, inner);
  assert.match(r.css, /.b-b_x-in\{display:grid;grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
  assert.match(r.css, /@media \(max-width:639px\)\{.b-b_x-in\{grid-template-columns:repeat\(1,minmax\(0,1fr\)\)\}\}/);
  const stack = buildBlockStyles("b_s", undefined, { ...inner, kind: "stack", direction: "row", justify: "between" });
  assert.match(stack.css, /display:flex;flex-direction:row;flex-wrap:nowrap;justify-content:space-between/);
  assert.match(stack.css, /flex-direction:column/);
});

test("backgrounds: color / gradient / image+overlay; theme tokens resolve", () => {
  const color = buildBlockStyles("b_c", styleSchema.parse({ background: { type: "color", color: "primary" } }));
  assert.match(color.css, /background-color:var\(--theme-primary,#4f46e5\)/);
  const dark = buildBlockStyles("b_d", styleSchema.parse({ background: { type: "color", color: "#000" } }));
  assert.match(dark.css, /color:#ffffff/);
  const grad = buildBlockStyles("b_g", styleSchema.parse({ background: { type: "gradient", gradient: { from: "#ff0000", via: "accent", to: "#0000ff", angle: 45 } } }));
  assert.match(grad.css, /linear-gradient\(45deg,#ff0000,var\(--theme-accent,#f59e0b\),#0000ff\)/);
  const img = buildBlockStyles(
    "b_i",
    styleSchema.parse({ background: { type: "image", image: { url: "/uploads/a.jpg", position: "top-left", size: "contain", fixed: true }, overlay: { color: "#000000", opacity: 40 } } }),
  );
  assert.equal(img.inline.backgroundImage, 'linear-gradient(rgba(0,0,0,0.4),rgba(0,0,0,0.4)), url("/uploads/a.jpg")');
  assert.match(img.css, /background-position:0 0,left top/);
  assert.match(img.css, /background-attachment:fixed/);
  assert.match(img.css, /background-attachment:scroll/);
  assert.ok(!img.css.includes("uploads"), "URL never enters the stylesheet");
});

test("animation: css only under no-preference, flagged for the client wrapper", () => {
  const r = buildBlockStyles("b_a", styleSchema.parse({ animation: { type: "slide-up", duration: 400, delay: 100, once: false } }));
  assert.equal(r.animated, true);
  assert.equal(r.animationOnce, false);
  assert.match(r.css, /@media \(prefers-reduced-motion:no-preference\)\{/);
  assert.match(r.css, /translateY\(24px\)/);
  assert.match(r.css, /400ms ease 100ms/);
  const none = buildBlockStyles("b_a", styleSchema.parse({ animation: { type: "none" } }));
  assert.equal(none.animated, false);
  assert.equal(none.css, "");
});

test("hostile values never reach the output", () => {
  // Through the schema they are rejected outright
  for (const bad of ["</style><script>alert(1)</script>", "red;}body{display:none", "url(javascript:alert(1))", '"}', "primary;x"]) {
    assert.equal(styleSchema.safeParse({ textColor: bad }).success, false, bad);
    assert.equal(styleSchema.safeParse({ background: { type: "color", color: bad } }).success, false, bad);
    assert.equal(styleSchema.safeParse({ border: { color: bad } }).success, false, bad);
  }
  // Even if validation were bypassed, the generator re-validates everything it emits
  const hostile = {
    textColor: "</style><script>",
    background: { type: "gradient", gradient: { from: "red;}", to: "url(javascript:1)", angle: 10 } },
    border: { width: 2, style: "solid;}", color: "expression(1)", radius: "9999px;}" },
    shadow: "}body{",
    spacing: { paddingTop: "1px;}body{color:red" as unknown as number, paddingBottom: 99999 },
    minHeight: "100vh;}" as unknown as number,
    animation: { type: "x;}", duration: 1e9, delay: -5 },
  } as unknown as Parameters<typeof buildBlockStyles>[1];
  const r = buildBlockStyles("b_h", hostile);
  assert.match(r.css, SAFE_CSS);
  for (const needle of ["</style", "<script", "javascript", "expression", "url(", "body{", "red;}"]) assert.ok(!r.css.includes(needle), needle);
  assert.match(r.css, /padding-bottom:calc\(400px/); // clamped
  // hostile ids produce no class at all, hence no css
  for (const id of ['b_x"}</style>', "b x", "b_a{}", "", "b_" + "a".repeat(70), "b_x\n"]) {
    assert.equal(blockClass(id), null, id);
    assert.equal(buildBlockStyles(id, { spacing: { paddingTop: 5 } } as never).css, "");
  }
});

test("background image url whitelist", () => {
  assert.equal(cssSafeUrl("/uploads/a.png"), "/uploads/a.png");
  assert.equal(cssSafeUrl("https://cdn.example.com/a.jpg?w=800&q=80"), "https://cdn.example.com/a.jpg?w=800&q=80");
  for (const bad of ["javascript:alert(1)", "https://x.com/a\"b", "https://x.com/a)b", "https://x.com/a b", "https://x.com/a'b", "https://x.com/a;b", "//evil.com/a.png", "https://x.com/a\\b", "data:image/png;base64,AAAA"]) {
    assert.equal(cssSafeUrl(bad), null, bad);
  }
  const r = buildBlockStyles("b_u", { background: { type: "image", image: { url: "https://x.com/a)b", alt: "", position: "center", size: "cover", repeat: "no-repeat", fixed: false } } } as never);
  assert.deepEqual(r.inline, {});
});

test("resolveColor", () => {
  assert.equal(resolveColor("#ABC"), "#abc");
  assert.equal(resolveColor("muted"), "var(--theme-muted,#f5f5f5)");
  for (const bad of ["red", "#12", "primary ", "var(--x)", "", null, 5]) {
    assert.equal(resolveColor(bad), bad === "primary " ? "var(--theme-primary,#4f46e5)" : null);
  }
});

test("legacy v1 keys still map to the same classes", () => {
  assert.deepEqual(legacyStyleClasses(undefined, "py-8").classes, ["py-8"]);
  const l = legacyStyleClasses(styleSchema.parse({ paddingY: "xl", background: "dark", textAlign: "center", hideOnMobile: true }), "py-8");
  assert.deepEqual(l.classes, ["py-24", "bg-neutral-900 text-white", "text-center", "max-md:hidden"]);
  const h = legacyStyleClasses(styleSchema.parse({ background: "#fff" }), "py-0");
  assert.deepEqual(h.css, { backgroundColor: "#fff" });
  assert.ok(h.classes.includes("text-neutral-900"));
  assert.ok(legacyStyleClasses(styleSchema.parse({ hideOnMobile: true, hideOnDesktop: true }), "").classes.includes("hidden"));
});

test("style schema accepts v1 and v2 shapes, rejects out-of-range values", () => {
  const ok = (s: unknown) => parseBlockProps("Spacer", { style: s }) !== null;
  assert.ok(ok({ paddingY: "lg", background: "muted" }));
  assert.ok(ok({ spacing: { paddingTop: 400, marginTop: -100, marginBottom: 400 } }));
  assert.equal(ok({ spacing: { paddingTop: 401 } }), false);
  assert.equal(ok({ spacing: { marginTop: -101 } }), false);
  assert.equal(ok({ opacity: 9 }), false);
  assert.equal(ok({ opacity: 100 }), true);
  assert.equal(ok({ minHeight: "screen" }), true);
  assert.equal(ok({ minHeight: 1201 }), false);
  assert.equal(ok({ maxWidth: 319 }), false);
  assert.equal(ok({ maxWidth: "none" }), true);
  assert.equal(ok({ border: { width: 13 } }), false);
  assert.equal(ok({ border: { radius: "full" } }), true);
  assert.equal(ok({ border: { radius: 65 } }), false);
  assert.equal(ok({ shadow: "huge" }), false);
  assert.equal(ok({ animation: { type: "zoom", duration: 99 } }), false);
  assert.equal(ok({ animation: { type: "zoom", duration: 1500, delay: 1000 } }), true);
  assert.equal(ok({ background: { type: "image", overlay: { opacity: 91 } } }), false);
  assert.equal(ok({ background: { type: "image", image: { url: "javascript:alert(1)" } } }), false);
  assert.equal(ok({ background: { type: "gradient", gradient: { angle: 361 } } }), false);
  assert.equal(ok({ responsive: { mobile: { columns: 5 } } }), false);
  assert.equal(ok({ responsive: { tablet: { fontScale: 49 } } }), false);
  assert.equal(ok({ responsive: { tablet: { gap: 121 } } }), false);
});
