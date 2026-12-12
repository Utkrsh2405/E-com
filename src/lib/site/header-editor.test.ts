import assert from "node:assert/strict";
import { test } from "node:test";
import type { NavItem } from "@/lib/navigation/schema";
import { megaLabelOptions } from "@/components/nav/header-utils";
import { DEFAULT_FOOTER } from "./footer-schema";
import { addColumn, changeColumnType, moveColumn, normalizeSocialUrl, togglePayment } from "./footer-editor";
import { DEFAULT_HEADER } from "./header-schema";
import {
  addMenuChild, addMenuItem, buildDestinations, countMenuChanges, describeChanges, destinationChoice, humanizeIssue, moveMenuItem,
  nearestLogoSize, normalizeWebAddress, panelToRegion, regionToPanel, removeMenuChild, summarizeChanges, type DesignDoc,
} from "./header-editor";

const menu: NavItem[] = [{ label: "Home", href: "/" }, { label: "Shop", href: "/products" }, { label: "Blog", href: "/blog" }];
const doc = (): DesignDoc => ({ header: structuredClone(DEFAULT_HEADER), footer: structuredClone(DEFAULT_FOOTER), headerMenu: structuredClone(menu), footerMenu: structuredClone(menu) });

test("menu ops are immutable and ordered", () => {
  const next = addMenuItem(menu, { label: "Sale", href: "/collections/sale" });
  assert.equal(menu.length, 3);
  assert.equal(next.length, 4);
  assert.deepEqual(moveMenuItem(menu, 0, 2).map((i) => i.label), ["Shop", "Blog", "Home"]);
  assert.deepEqual(moveMenuItem(menu, 5, 0).map((i) => i.label), ["Home", "Shop", "Blog"]);
});

test("dropdown add and last child removal restores a plain item", () => {
  const a = addMenuChild(menu, 1);
  assert.equal(a[1].children?.length, 1);
  const b = removeMenuChild(a, 1, 0);
  assert.equal("children" in b[1], false);
});

test("destinations and web address", () => {
  const d = buildDestinations([{ title: "Sale", slug: "sale" }], [{ title: "About", slug: "about" }]);
  assert.equal(destinationChoice("/collections/sale", d), "/collections/sale");
  assert.equal(destinationChoice("https://x.com", d), "__url__");
  assert.equal(normalizeWebAddress("example.com/a"), "https://example.com/a");
  assert.equal(normalizeWebAddress("/x"), "/x");
  assert.equal(normalizeWebAddress("http://a.com"), "https://a.com");
});

test("region to panel mapping", () => {
  assert.deepEqual(regionToPanel("logo", "header"), { tab: "header", panel: "logo" });
  assert.equal(regionToPanel("social", "header"), null);
  assert.deepEqual(regionToPanel("column:2", "footer"), { tab: "footer", panel: "column", index: 2 });
  assert.equal(regionToPanel("column:x", "footer"), null);
  assert.equal(regionToPanel(null, "footer"), null);
  assert.equal(panelToRegion({ tab: "footer", panel: "column", index: 1 }), "column:1");
});

test("logo size snaps to nearest", () => {
  assert.equal(nearestLogoSize(20), "small");
  assert.equal(nearestLogoSize(40), "medium");
  assert.equal(nearestLogoSize(80), "large");
});

test("diff summary", () => {
  const a = doc();
  assert.deepEqual(summarizeChanges(a, doc()), []);
  const b = doc();
  b.header.logo.text = "Acme";
  b.headerMenu = addMenuItem(addMenuItem(b.headerMenu, { label: "A", href: "/" }), { label: "B", href: "/" });
  assert.equal(describeChanges(summarizeChanges(a, b)), "You changed: logo, 2 header menu items");
  assert.equal(describeChanges([]), "No changes to publish");
  assert.equal(countMenuChanges(menu, moveMenuItem(menu, 0, 1)), 1);
});

test("humanized validation", () => {
  assert.equal(humanizeIssue(["social", "instagram"], "Social links must be https URLs"), "Instagram link needs to start with https://.");
  assert.equal(humanizeIssue(["columns", 1, "email"], "Invalid email"), "Column 2 email does not look like an email address.");
});

test("footer ops", () => {
  const f = addColumn(DEFAULT_FOOTER, "newsletter");
  assert.equal(f.columns.length, 2);
  assert.equal(moveColumn(f, 1, 0).columns[0].type, "newsletter");
  assert.equal(changeColumnType(f, 1, "contact").columns[1].type, "contact");
  assert.deepEqual(togglePayment(DEFAULT_FOOTER, "upi").payments, ["upi"]);
  assert.equal(normalizeSocialUrl("instagram", "@acme"), "https://instagram.com/acme");
  assert.equal(normalizeSocialUrl("facebook", "facebook.com/acme"), "https://facebook.com/acme");
  assert.equal(normalizeSocialUrl("x", ""), "");
});

test("megaLabelOptions: lists top-level labels not already used by another mega entry, dedupes, keeps the entry's own label editable", () => {
  const items: NavItem[] = [{ label: "Home", href: "/" }, { label: "Shop", href: "/products" }, { label: "Shop", href: "/products-2" }, { label: " ", href: "/x" }, { label: "Blog", href: "/blog" }];
  const mega = [{ label: "Shop", columns: [], promo: null }];
  assert.deepEqual(megaLabelOptions(items, mega), ["Home", "Blog"]);
  assert.deepEqual(megaLabelOptions(items, mega, "Shop"), ["Home", "Shop", "Blog"]);
  assert.deepEqual(megaLabelOptions(items, []), ["Home", "Shop", "Blog"]);
});
