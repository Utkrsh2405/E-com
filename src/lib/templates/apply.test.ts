import test from "node:test";
import assert from "node:assert/strict";
import { FALLBACK_ITEMS, navItemsSchema, type NavItem } from "@/lib/navigation/schema";
import { DEFAULT_FOOTER, footerConfigSchema } from "@/lib/site/footer-schema";
import { DEFAULT_HEADER, headerConfigSchema } from "@/lib/site/header-schema";
import { MAX_BACKUPS, addMenuLinks, applySchema, footerWithTemplate, headerWithTemplate, parseBackups, removeMenuLinks } from "./apply";
import { TEMPLATES, TEMPLATE_PAGES } from "./index";

test("header and footer keep the merchant's content", () => {
  const mine = { ...DEFAULT_HEADER, logo: { imageUrl: "/logo.png", text: "Mine", height: 40 }, showSearch: false, transparentOverHero: true };
  for (const t of TEMPLATES) {
    const h = headerWithTemplate(mine, t);
    assert.ok(headerConfigSchema.safeParse(h).success);
    assert.deepEqual([h.logo, h.showSearch, h.announcement, h.mega], [mine.logo, false, mine.announcement, mine.mega]);
    assert.equal(h.transparentOverHero, false);
    const f = footerWithTemplate({ ...DEFAULT_FOOTER, copyright: "Mine" }, t);
    assert.ok(footerConfigSchema.safeParse(f).success);
    assert.deepEqual([f.copyright, f.columns], ["Mine", DEFAULT_FOOTER.columns]);
  }
});

test("menu links: only the missing ones are added, and undo removes only those", () => {
  const fresh = addMenuLinks(null, "header", TEMPLATE_PAGES);
  assert.deepEqual(fresh.items.map((i) => i.href), ["/", "/products", "/collections", "/blog", "/pages/about", "/pages/contact"]);
  assert.equal(FALLBACK_ITEMS.length, 5, "the shared default is not changed");
  assert.deepEqual(addMenuLinks(null, "footer", ["home"]).added, []);

  const mine: NavItem[] = [{ label: "Shop", href: "/products", children: [{ label: "About us", href: "/story" }] }, { label: "Contact", href: "/contact" }];
  const r = addMenuLinks(mine, "footer", TEMPLATE_PAGES);
  assert.deepEqual(r.added.map((i) => i.label), ["FAQ", "Shipping & returns"], "existing About and Contact are kept");
  assert.deepEqual(addMenuLinks(r.items, "footer", TEMPLATE_PAGES).added, [], "applying twice adds nothing");
  assert.ok(navItemsSchema.safeParse(r.items).success);
  assert.deepEqual(removeMenuLinks([...r.items, { label: "New", href: "/new" }], r.added), [...mine, { label: "New", href: "/new" }]);

  const full = Array.from({ length: 49 }, (_, i) => ({ label: `L${i}`, href: `/l${i}` }));
  assert.ok(navItemsSchema.safeParse(addMenuLinks(full, "footer", TEMPLATE_PAGES).items).success, "never more than the menu allows");
});

test("backups: bad entries are dropped, the list is capped", () => {
  const ok = { id: "1", at: "2026-01-01", by: null, template: "volt", pages: [{ slug: null, before: null }], look: null, menus: [] };
  assert.deepEqual(parseBackups(null), []);
  assert.deepEqual(parseBackups({ items: "x" }), []);
  assert.deepEqual(parseBackups({ items: [{ id: 1 }, ok] }), [ok]);
  assert.equal(parseBackups({ items: Array(9).fill(ok) }).length, MAX_BACKUPS);
});

test("apply input is checked", () => {
  assert.ok(applySchema.safeParse({ id: "volt", pages: ["home", "faq"], look: true }).success);
  for (const bad of [null, { id: "volt" }, { id: "volt", pages: ["cart"], look: true }, { id: "volt", pages: [], look: "yes" }]) assert.equal(applySchema.safeParse(bad).success, false);
});
