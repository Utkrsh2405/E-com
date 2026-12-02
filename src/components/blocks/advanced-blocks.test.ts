import { test } from "node:test";
import assert from "node:assert/strict";
import { BLOCK_TYPES, getBlockDef, newBlock, parseBlockProps } from "./registry";
import { SIMPLE_META, SIMPLE_GROUPS } from "./simple-meta";
import { TEMPLATES } from "./templates";
import { cellKind, isValidTarget, lines, parseMapEmbed } from "./embed";
import { validateBlocks } from "../../lib/pages/schema";

const NEW = ["StatsCounters", "PricingTable", "LogoCloud", "TeamMembers", "Timeline", "ComparisonTable", "NewsletterSignup", "Accordion", "ProductSpotlight", "BlogPostsGrid", "ContactMap", "VideoTextSplit", "TrustBadges", "BenefitsStrip", "CountdownTimer", "MarqueeTicker", "Tabs", "BeforeAfter", "ImageHotspots", "SocialFeed", "TestimonialSlider", "CouponBanner"];
const ok = (t: string, p: unknown) => parseBlockProps(t, p) !== null;

test("at least 18 new blocks, registered with simple-meta and fields", () => {
  assert.ok(NEW.length >= 18);
  for (const t of NEW) {
    assert.ok(BLOCK_TYPES.includes(t), t);
    const def = getBlockDef(t)!;
    assert.ok(def.fields.length > 0, t);
    const names = new Set(def.fields.map((f) => f.name));
    const meta = SIMPLE_META[t];
    assert.ok(meta, `simple meta ${t}`);
    assert.ok(SIMPLE_GROUPS.includes(meta.group));
    for (const f of meta.fields) assert.ok(names.has(f.name), `${t}.${f.name}`);
    assert.ok(ok(t, {}), t);
    assert.ok(newBlock(t));
    assert.equal(validateBlocks([{ id: "b_x1", type: t, props: {} }]).ok, true, t);
  }
});

test("unsafe URLs and bad values rejected", () => {
  assert.equal(ok("LogoCloud", { items: [{ image: { url: "javascript:1" } }] }), false);
  assert.equal(ok("BlogPostsGrid", { items: [{ href: "data:text/html,x" }] }), false);
  assert.equal(ok("SocialFeed", { links: [{ platform: "instagram", href: "//evil.com" }] }), false);
  assert.equal(ok("NewsletterSignup", { action: "javascript:alert(1)" }), false);
  assert.equal(ok("NewsletterSignup", { fieldName: "a b" }), false);
  assert.equal(ok("ContactMap", { mapUrl: "https://evil.com/maps/embed" }), false);
  assert.equal(ok("ContactMap", { mapUrl: "https://www.google.com/maps/embed?pb=abc" }), true);
  assert.equal(ok("VideoTextSplit", { videoUrl: "https://evil.com/x" }), false);
  assert.equal(ok("VideoTextSplit", { videoUrl: "https://youtu.be/dQw4w9WgXcQ" }), true);
  assert.equal(ok("CouponBanner", { code: "<script>" }), false);
  assert.equal(ok("CountdownTimer", { target: "tomorrow" }), false);
  assert.equal(ok("CountdownTimer", { target: "2030-01-01T10:00" }), true);
  assert.equal(ok("TrustBadges", { items: [{ icon: "evil", label: "x" }] }), false);
});

test("item limits enforced", () => {
  assert.equal(ok("PricingTable", { plans: Array.from({ length: 5 }, () => ({})) }), false);
  assert.equal(ok("StatsCounters", { items: Array.from({ length: 7 }, () => ({})) }), false);
  assert.equal(ok("Tabs", { items: Array.from({ length: 9 }, () => ({})) }), false);
  assert.equal(ok("ComparisonTable", { columns: [] }), false);
  assert.equal(ok("ImageHotspots", { spots: [{ x: 120, y: 5 }] }), false);
  assert.equal(ok("TestimonialSlider", { items: Array.from({ length: 13 }, () => ({})) }), false);
});

test("templates using new blocks validate", () => {
  for (const id of ["social-proof", "pricing-page", "sale-launch", "about-story"]) {
    const t = TEMPLATES.find((x) => x.id === id)!;
    assert.ok(t, id);
    assert.equal(validateBlocks(t.build()).ok, true, id);
  }
});

test("embed helpers", () => {
  assert.equal(parseMapEmbed("http://www.google.com/maps/embed?pb=1"), null);
  assert.equal(parseMapEmbed("https://user:p@www.google.com/maps/embed?pb=1"), null);
  assert.ok(parseMapEmbed("https://www.openstreetmap.org/export/embed.html?bbox=1"));
  assert.equal(isValidTarget(""), true);
  assert.equal(isValidTarget("2026-13-45T10:00"), false);
  assert.equal(isValidTarget("2026-02-30"), false);
  assert.equal(isValidTarget("2026-02-30T10:00"), false);
  assert.equal(isValidTarget("2028-02-29"), true);
  assert.deepEqual(lines(" a\n\n b \r\nc", 2), ["a", "b"]);
  assert.equal(cellKind("Yes"), "yes");
  assert.equal(cellKind("-"), "no");
  assert.equal(cellKind("24/7"), "text");
});
