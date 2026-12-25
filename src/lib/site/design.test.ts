import assert from "node:assert/strict";
import { test } from "node:test";
import { parseEnvelope, publishDraft, withDraft } from "./envelope";
import { BLOCK_TEMPLATES, DEFAULT_FOOTER, FOOTER_PRESETS, footerConfigSchema, parseFooterConfig, renderCopyright } from "./footer-schema";
import { DEFAULT_HEADER, HEADER_PRESETS, headerConfigSchema, parseHeaderConfig } from "./header-schema";
import { NEWSLETTER_CAP, addSubscriber, emailSchema, parseSubscribers } from "./newsletter";

test("defaults and presets validate", () => {
  assert.ok(headerConfigSchema.safeParse(DEFAULT_HEADER).success);
  assert.ok(footerConfigSchema.safeParse(DEFAULT_FOOTER).success);
  for (const p of HEADER_PRESETS) assert.ok(headerConfigSchema.safeParse(p.apply(structuredClone(DEFAULT_HEADER))).success, p.id);
  for (const p of FOOTER_PRESETS) assert.ok(footerConfigSchema.safeParse(p.apply(structuredClone(DEFAULT_FOOTER))).success, p.id);
  for (const b of Object.values(BLOCK_TEMPLATES)) assert.ok(footerConfigSchema.safeParse({ ...DEFAULT_FOOTER, columns: [b] }).success, b.type);
});

test("header rejects unsafe urls, bad colors, unknown keys and oversize lists", () => {
  const bad = (patch: object) => headerConfigSchema.safeParse({ ...DEFAULT_HEADER, ...patch }).success;
  assert.equal(bad({ logo: { ...DEFAULT_HEADER.logo, imageUrl: "javascript:alert(1)" } }), false);
  assert.equal(bad({ logo: { ...DEFAULT_HEADER.logo, imageUrl: "data:image/png;base64,xx" } }), false);
  assert.equal(bad({ logo: { ...DEFAULT_HEADER.logo, imageUrl: "http://evil.example/x.png" } }), false);
  assert.equal(bad({ logo: { ...DEFAULT_HEADER.logo, imageUrl: "//evil.example/x.png" } }), false);
  assert.equal(bad({ logo: { ...DEFAULT_HEADER.logo, imageUrl: "https://cdn.example/x.png" } }), true);
  assert.equal(bad({ style: { ...DEFAULT_HEADER.style, bg: "red; background:url(x)" } }), false);
  assert.equal(bad({ style: { ...DEFAULT_HEADER.style, bg: "#12ab9f" } }), true);
  assert.equal(bad({ extra: 1 }), false);
  assert.equal(bad({ announcement: { ...DEFAULT_HEADER.announcement, messages: Array.from({ length: 6 }, () => ({ text: "x", href: "" })) } }), false);
  assert.equal(bad({ mega: Array.from({ length: 11 }, () => ({ label: "A", columns: [], promo: null })) }), false);
  assert.equal(bad({ style: { ...DEFAULT_HEADER.style, height: 500 } }), false);
});

test("header 'side' and 'split' layouts validate, and old configs without new style fields still parse", () => {
  const side = headerConfigSchema.safeParse({ ...DEFAULT_HEADER, layout: "side", style: { ...DEFAULT_HEADER.style, sidePosition: "right", sideWidth: 300 } });
  assert.ok(side.success);
  assert.equal(side.success && side.data.style.sidePosition, "right");
  assert.ok(headerConfigSchema.safeParse({ ...DEFAULT_HEADER, layout: "split" }).success);

  // Simulate a config saved before sidePosition/sideWidth existed: parse must still succeed via .default().
  const oldStyle = { ...DEFAULT_HEADER.style } as Record<string, unknown>;
  delete oldStyle.sidePosition;
  delete oldStyle.sideWidth;
  const legacy = headerConfigSchema.safeParse({ ...DEFAULT_HEADER, style: oldStyle });
  assert.ok(legacy.success);
  assert.equal(legacy.success && legacy.data.style.sidePosition, "left");
  assert.equal(legacy.success && legacy.data.style.sideWidth, 240);
});

test("footer rejects unsafe social/link urls and too many columns", () => {
  const f = (patch: object) => footerConfigSchema.safeParse({ ...DEFAULT_FOOTER, ...patch }).success;
  assert.equal(f({ social: { ...DEFAULT_FOOTER.social, instagram: "javascript:x" } }), false);
  assert.equal(f({ social: { ...DEFAULT_FOOTER.social, instagram: "/relative" } }), false);
  assert.equal(f({ social: { ...DEFAULT_FOOTER.social, instagram: "https://instagram.com/shop" } }), true);
  assert.equal(f({ legalLinks: [{ label: "x", href: "javascript:1" }] }), false);
  assert.equal(f({ columns: Array.from({ length: 7 }, () => BLOCK_TEMPLATES.menu) }), false);
  assert.equal(f({ columns: [{ type: "contact", title: "c", address: "", email: "not-an-email", phone: "", hours: "" }] }), false);
  assert.equal(f({ columns: [{ type: "script", title: "c" }] }), false);
});

test("parse helpers return null on invalid stored data", () => {
  assert.equal(parseHeaderConfig({ layout: "nope" }), null);
  assert.equal(parseFooterConfig("x"), null);
  assert.deepEqual(parseHeaderConfig(DEFAULT_HEADER), DEFAULT_HEADER);
});

test("copyright {year} token", () => {
  assert.equal(renderCopyright("(c) {year} Shop {YEAR}", new Date("2031-05-01T00:00:00Z")), "(c) 2031 Shop 2031");
  assert.equal(renderCopyright("{year}{ year }", new Date("2031-05-01T00:00:00Z")), "2031{ year }");
});

test("draft/publish envelope", () => {
  const empty = parseEnvelope(undefined, parseHeaderConfig);
  assert.deepEqual(empty, { published: null, draft: null });
  const bare = parseEnvelope(DEFAULT_HEADER, parseHeaderConfig);
  assert.deepEqual(bare.published, DEFAULT_HEADER);
  const wrapped = parseEnvelope({ published: DEFAULT_HEADER, draft: { layout: "bad" } }, parseHeaderConfig);
  assert.equal(wrapped.draft, null);
  const d = withDraft(bare, { ...DEFAULT_HEADER, sticky: false });
  assert.equal(d.published?.sticky, true);
  assert.equal(d.draft?.sticky, false);
  const p = publishDraft(d, d.draft!);
  assert.equal(p.published?.sticky, false);
  assert.equal(p.draft, null);
});

test("newsletter: validation, dedupe, cap", () => {
  assert.equal(emailSchema.safeParse("A@B.com").success, true);
  assert.equal(emailSchema.parse("  USER@Example.COM "), "user@example.com");
  for (const bad of ["x", "a@b", "a b@c.com", "a@b.com,c@d.com", "<x>@y.com", "a@b.c"]) assert.equal(emailSchema.safeParse(bad).success, false, bad);
  let r = addSubscriber([], "a@b.com", new Date("2030-01-01T00:00:00Z"));
  assert.equal(r.status, "added");
  r = addSubscriber(r.list, "A@B.com");
  assert.equal(r.status, "duplicate");
  assert.equal(r.list.length, 1);
  const full = Array.from({ length: 3 }, (_, i) => ({ e: `u${i}@x.com`, at: "t" }));
  assert.equal(addSubscriber(full, "new@x.com", new Date(), 3).status, "full");
  assert.equal(parseSubscribers({ items: [{ e: "a@b.com", at: "t" }, { e: 1 }] }).length, 1);
  assert.equal(parseSubscribers(null).length, 0);
  assert.ok(NEWSLETTER_CAP > 0);
});
