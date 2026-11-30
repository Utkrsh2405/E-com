import assert from "node:assert/strict";
import { test } from "node:test";
import type { Block } from "@/components/blocks/tree";
import { blockTips, buttonTip, contrastTip, pictureTip } from "./ContentTips";
import { alignOf, animOf, animationFor, bgPresetOf, bgValueFor, borderFor, cornerOf, photoOf, showOn, spacePresetOf, spacingFor, textPresetOf, textValueFor, widthOf } from "./StylePresets";

test("background presets round-trip", () => {
  for (const p of ["light", "soft", "brand", "dark"] as const) assert.equal(bgPresetOf({ background: bgValueFor(p) }), p);
  const photo = bgValueFor("photo", { url: "https://x.test/a.jpg", darkness: 40 });
  assert.equal(bgPresetOf({ background: photo }), "photo");
  assert.deepEqual(photoOf({ background: photo }), { url: "https://x.test/a.jpg", alt: "", darkness: 40 });
  assert.equal(bgPresetOf({ background: "#123456" }), "custom");
  assert.equal(bgPresetOf({ background: { type: "gradient" } }), "custom");
  assert.equal(bgPresetOf({}), "light");
  assert.equal(bgValueFor("custom", "nope"), "none");
});

test("text colour presets", () => {
  assert.equal(textPresetOf({}), "auto");
  assert.equal(textPresetOf({ textColor: textValueFor("light") }), "light");
  assert.equal(textPresetOf({ textColor: "#111827" }), "dark");
  assert.equal(textPresetOf({ textColor: "primary" }), "custom");
});

test("spacing maps to nearest preset with custom fallback", () => {
  assert.equal(spacePresetOf({}), "medium");
  assert.equal(spacePresetOf({ spacing: { paddingTop: 0, paddingBottom: 0 } }), "none");
  assert.equal(spacePresetOf({ spacing: { paddingTop: 24, paddingBottom: 24 } }), "small");
  assert.equal(spacePresetOf({ spacing: { paddingTop: 120, paddingBottom: 100 } }), "large");
  assert.equal(spacePresetOf({ spacing: { paddingTop: 0, paddingBottom: 120 } }), "custom");
  assert.deepEqual(spacingFor({ spacing: { paddingLeft: 4, paddingTop: 9 } }, "large"), { paddingLeft: 4, paddingTop: 96, paddingBottom: 96 });
  assert.equal(spacingFor({ spacing: { paddingTop: 9 } }, "medium"), undefined);
});

test("corners, width, align, animation, visibility", () => {
  assert.equal(cornerOf({}), "none");
  assert.equal(cornerOf({ border: { radius: 8 } }), "soft");
  assert.equal(cornerOf({ border: { radius: 40 } }), "round");
  assert.equal(cornerOf({ border: { radius: "full" } }), "round");
  assert.equal(borderFor({}, "none"), undefined);
  assert.equal((borderFor({}, "soft") as { radius: number }).radius, 12);
  assert.equal((borderFor({ border: { width: 2, radius: 12 } }, "none") as { radius: number }).radius, 0);
  assert.equal(widthOf({ width: "wide" }), "wide");
  assert.equal(widthOf({}), "contained");
  assert.equal(alignOf({ textAlign: "center" }), "center");
  assert.equal(animOf({ animation: { type: "zoom" } }), "other");
  assert.equal(animationFor({}, "none"), undefined);
  assert.equal((animationFor({ animation: { type: "fade", duration: 900 } }, "slide-up") as { duration: number }).duration, 900);
  assert.deepEqual(showOn({ hideOnMobile: true }), { computer: true, phone: false });
});

test("tips are plain and non-blocking", () => {
  assert.equal(pictureTip({ url: "/a.jpg", alt: "" })?.id, "alt");
  assert.equal(pictureTip({ url: "/a.jpg", alt: "A shirt" }), null);
  assert.equal(pictureTip({ url: "", alt: "" }), null);
  assert.equal(buttonTip({ label: "", href: "/" })?.id, "btn-text");
  assert.equal(buttonTip({ label: "Go", href: "" })?.id, "btn-link");
  assert.equal(buttonTip({ label: "", href: "" }), null);
  const colors = { background: "#ffffff", primary: "#4f46e5" };
  assert.equal(contrastTip({ textColor: "#eeeeee" }, colors)?.id, "contrast");
  assert.equal(contrastTip({ textColor: "#000000" }, colors), null);
  assert.equal(contrastTip({ textColor: "#eeeeee", background: bgValueFor("photo", { url: "/x" }) }, colors), null);
  const b: Block = { id: "a", type: "HeroBanner", props: { image: { url: "/a", alt: "" }, ctas: [{ label: "", href: "/x" }] } };
  assert.deepEqual(blockTips(b, colors).map((t) => t.id), ["alt", "btn-text"]);
});
