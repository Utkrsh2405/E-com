import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { MAX_CHILDREN, MAX_DEPTH, MAX_TOTAL_BLOCKS, flattenWithMeta } from "@/components/blocks/tree";
import { validateBlocks } from "@/lib/pages/schema";
import { appAccent, contrast, themeAppCss } from "@/lib/pages/theme-app";
import { DEFAULT_THEME, themeSchema } from "@/lib/pages/theme-shared";
import { DEFAULT_HEADER, headerConfigSchema } from "@/lib/site/header-schema";
import { TEMPLATES, TEMPLATE_GROUPS, TEMPLATE_PAGES, getTemplate } from "./index";

const ART = path.join(process.cwd(), "public", "theme", "templates");
const LINKS = new Set(["/products", "/pages/about", "/pages/contact", "/pages/faq", "/pages/shipping-returns", "/account/orders", "/returns", "/wishlist"]);

test("twenty templates, all different", () => {
  assert.equal(TEMPLATES.length, 20);
  for (const key of ["id", "name", "sells", "summary"] as const) assert.equal(new Set(TEMPLATES.map((t) => t[key])).size, 20, key);
  assert.equal(new Set(TEMPLATES.map((t) => [t.hero, ...t.home].join())).size, 20, "home page layouts");
  assert.equal(new Set(TEMPLATES.map((t) => t.theme.colors.primary)).size, 20, "colors");
  for (const g of TEMPLATE_GROUPS) assert.ok(TEMPLATES.some((t) => t.group === g), g);
  assert.equal(getTemplate("nope"), undefined);
});

for (const t of TEMPLATES) {
  test(`template ${t.id}`, () => {
    assert.ok(themeSchema.safeParse(t.theme).success);
    assert.ok(headerConfigSchema.safeParse({ ...DEFAULT_HEADER, layout: t.header.layout, menuPosition: t.header.menuPosition, style: { ...DEFAULT_HEADER.style, ...t.header.style } }).success);
    const c = t.theme.colors;
    const pairs: [string, string, number, string][] = [
      [c.text, c.background, 7, "text"],
      [c.text, c.muted, 7, "text on tint"],
      ["#ffffff", c.primary, 4.5, "button"],
      ["#ffffff", c.secondary, 7, "dark band"],
      [c.text, t.wide, 7, "text on the wide picture's color"],
      [c.primary, c.background, 3, "button edge"],
      [t.header.style.fg ?? "", t.header.style.bg ?? "", 7, "header"],
    ];
    for (const [a, b, min, what] of pairs) assert.ok(contrast(a, b) >= min, `${what}: ${contrast(a, b).toFixed(2)} < ${min}`);
    assert.equal(contrast(c.background, "#000000") < contrast(c.background, "#ffffff"), t.dark, "dark flag");
    // The wide picture must start with the color of the section above it.
    assert.ok(readFileSync(path.join(ART, t.id, "wide.svg"), "utf8").includes(`<rect width="2100" height="900" fill="${t.wide}"/>`), "wide color");

    for (const page of TEMPLATE_PAGES) {
      const tree = t.build(page);
      const v = validateBlocks(tree);
      assert.ok(v.ok, `${page}: ${v.ok ? "" : v.error}`);
      const flat = flattenWithMeta(tree);
      assert.ok(flat.length <= MAX_TOTAL_BLOCKS && flat.length >= 8, `${page}: ${flat.length} blocks`);
      const ids = flat.map((e) => e.block.id);
      assert.equal(new Set(ids).size, ids.length, "unique ids");
      assert.ok(!t.build(page).some((b) => ids.includes(b.id)), "fresh ids per build");
      for (const e of flat) {
        assert.ok(e.depth <= MAX_DEPTH && (e.block.children?.length ?? 0) <= MAX_CHILDREN);
        assert.notEqual(e.block.type, "CustomCode");
      }
      assert.equal(flat.filter((e) => e.block.type === "Heading" && e.block.props.level === "h1").length, 1, `${page}: one h1`);
      if (page === "contact") assert.equal(flat.filter((e) => e.block.type === "ContactForm").length, 1);
      if (page === "home") assert.ok(flat.some((e) => e.block.type === "ProductGrid"));

      const json = JSON.stringify(tree);
      for (const [, url] of json.matchAll(/"url":"([^"]+)"/g)) assert.ok(url.startsWith(`/theme/templates/${t.id}/`) && existsSync(path.join(process.cwd(), "public", url)), url);
      for (const [, href] of json.matchAll(/(?:"(?:link|href)":"|\]\()([^")]+)/g)) assert.ok(LINKS.has(href), `${page}: ${href}`);
      // A shop publishes this as it is, so it may not invent numbers, reviews or offers.
      assert.doesNotMatch(json, /lorem|guarantee[sd]? (?:by|for)|\d+%|free (?:shipping|delivery|returns)|\d+[- ]day|customers love|★|trusted by|since \d{4}|"rating"|coupon|[₹$€]\s?\d/i);
      assert.doesNotMatch(json, /undefined|NaN|\[object/);
    }
  });
}

test("artwork is plain, self-contained SVG", () => {
  assert.deepEqual(readdirSync(ART).filter((f) => !f.includes(".")).sort(), TEMPLATES.map((t) => t.id).sort());
  for (const t of TEMPLATES)
    for (const f of ["hero", "wide", "story", "a", "b", "c"]) {
      const s = readFileSync(path.join(ART, t.id, `${f}.svg`), "utf8");
      assert.ok(s.length < 20_000, `${t.id}/${f} size`);
      assert.doesNotMatch(s.replace('xmlns="http://www.w3.org/2000/svg"', ""), /<script|\son\w+=|href|https?:|<foreignObject|<style|url\(/i);
    }
});

test("shop accent follows the theme and stays readable", () => {
  assert.equal(themeAppCss(DEFAULT_THEME), "", "default theme changes nothing");
  assert.equal(themeAppCss({ ...DEFAULT_THEME, colors: { ...DEFAULT_THEME.colors, primary: "red;}" } }), "", "bad color is ignored");
  for (const primary of ["#ffffff", "#000000", "#ff0", "#ffee00", "#7f7f7f", ...TEMPLATES.map((t) => t.theme.colors.primary)]) {
    const { light, dark } = appAccent(primary);
    assert.ok(contrast(light.accent, "#ffffff") >= 4.5 && contrast(light.accent, light.fg) >= 4.5, `${primary} light`);
    assert.ok(contrast(light.softFg, light.soft) >= 4.5 && contrast(dark.softFg, dark.soft) >= 4.5, `${primary} soft`);
    assert.ok(contrast(dark.accent, "#1b2521") >= 4.5 && contrast(dark.accent, dark.fg) >= 4.5, `${primary} dark`);
  }
  assert.match(themeAppCss(TEMPLATES[0].theme), /^[^"'<>&]*$/);
});
