import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { activeChips, parseCatalogParams, toCatalogQuery } from "./catalog-params";
import { matchesFilters, runCatalog, searchScore, sortProducts, type CatalogProduct } from "./catalog-engine";
import { swatchColor } from "./swatch";
import { etaDateRange, findVariant, initialSelection, maxQty, optionValueState, parseEtaDays, stockBadge, discountPercent } from "./variant-select";

const mk = (id: string, o: Partial<CatalogProduct> = {}): CatalogProduct => ({
  id,
  title: id,
  slug: id,
  vendor: null,
  productType: null,
  tags: [],
  createdAt: 0,
  position: 0,
  description: "",
  image: null,
  hoverImage: null,
  options: [],
  trackInventory: true,
  variants: [{ id: id + "v", price: 10000, compare: null, stock: 5, backorder: false, opts: [] }],
  units: 0,
  rating: null,
  ...o,
});

describe("parseCatalogParams", () => {
  it("defaults", () => {
    const p = parseCatalogParams({});
    assert.equal(p.sort, "featured");
    assert.equal(p.page, 1);
    assert.deepEqual(p.options, {});
    assert.equal(p.inStock, false);
  });
  it("relevance only with q", () => {
    assert.equal(parseCatalogParams({ q: "shirt" }).sort, "relevance");
    assert.equal(parseCatalogParams({ sort: "relevance" }).sort, "featured");
  });
  it("rejects invalid values", () => {
    const p = parseCatalogParams({ sort: "hax", page: "-3", min: "abc", max: "1e9", q: "a\u0000b" });
    assert.equal(p.sort, "featured");
    assert.equal(p.page, 1);
    assert.equal(p.min, null);
    assert.equal(p.max, null);
    assert.equal(p.q, "");
  });
  it("clamps page and swaps inverted price", () => {
    const p = parseCatalogParams({ page: "99999", min: "500", max: "100" });
    assert.equal(p.page, 500);
    assert.deepEqual([p.min, p.max], [100, 500]);
  });
  it("parses repeated and option params, caps option names", () => {
    const p = parseCatalogParams({ vendor: ["A", "A", "B"], "opt.Size": ["M", "L"], "opt.Color": "Red", "opt.X": "1", "opt.Y": "2", "opt.__proto__": "x" });
    assert.deepEqual(p.vendors, ["A", "B"]);
    assert.deepEqual(p.options.Size, ["M", "L"]);
    assert.equal(Object.keys(p.options).length, 3);
    assert.equal(Object.getPrototypeOf(p.options), Object.prototype);
  });
  it("round-trips through toCatalogQuery", () => {
    const p = parseCatalogParams({ q: "tee", sort: "price-asc", min: "10", vendor: "Acme", "opt.Size": "M", avail: "in", page: "3" });
    const q = toCatalogQuery(p);
    const back = parseCatalogParams(Object.fromEntries(new URLSearchParams(q)));
    assert.deepEqual(back, p);
  });
  it("chips remove one filter", () => {
    const p = parseCatalogParams({ vendor: ["A", "B"], min: "5", avail: "in" });
    const chips = activeChips(p);
    assert.equal(chips.length, 4);
    const vendorA = chips.find((c) => c.key === "vendor:A");
    assert.deepEqual(vendorA?.remove.vendors, ["B"]);
  });
});

describe("search + filter + sort", () => {
  const a = mk("a", { title: "Cotton Shirt", vendor: "Acme", tags: ["summer"], createdAt: 3, units: 5, variants: [{ id: "a1", price: 20000, compare: null, stock: 2, backorder: false, opts: ["M"] }, { id: "a2", price: 25000, compare: null, stock: 0, backorder: false, opts: ["L"] }], options: [{ name: "Size", values: ["M", "L"] }] });
  const b = mk("b", { title: "Linen Pants", vendor: "Beta", createdAt: 5, units: 9, variants: [{ id: "b1", price: 15000, compare: null, stock: 0, backorder: false, opts: ["M"] }], options: [{ name: "Size", values: ["M"] }] });
  const c = mk("c", { title: "Shirt Dress", description: "great cotton", createdAt: 1, units: 1, variants: [{ id: "c1", price: 5000, compare: null, stock: 9, backorder: false, opts: [] }] });
  const all = [a, b, c];

  it("scores title higher than description and requires all tokens", () => {
    assert.ok(searchScore(a, "shirt") > searchScore(c, "cotton"));
    assert.equal(searchScore(a, "shirt pants"), 0);
    assert.ok(searchScore(a, "cott") > 0);
  });
  it("option + availability filter must be satisfied by one variant", () => {
    const f = parseCatalogParams({ "opt.Size": "L", avail: "in" });
    assert.equal(matchesFilters(a, f, 2), false); // L is sold out
    assert.equal(matchesFilters(a, parseCatalogParams({ "opt.Size": "M", avail: "in" }), 2), true);
  });
  it("price filter converts major to minor", () => {
    const f = parseCatalogParams({ min: "100", max: "210" });
    assert.equal(matchesFilters(a, f, 2), true);
    assert.equal(matchesFilters(c, f, 2), false);
  });
  it("sort mappings", () => {
    assert.deepEqual(sortProducts(all, "price-asc").map((p) => p.id), ["c", "b", "a"]);
    assert.deepEqual(sortProducts(all, "price-desc").map((p) => p.id), ["a", "b", "c"]);
    assert.deepEqual(sortProducts(all, "newest").map((p) => p.id), ["b", "a", "c"]);
    assert.deepEqual(sortProducts(all, "best-selling").map((p) => p.id), ["b", "a", "c"]);
    assert.deepEqual(sortProducts(all, "title-asc").map((p) => p.id), ["a", "b", "c"]);
  });
  it("runCatalog facets are disjunctive and paginate", () => {
    const r = runCatalog(all, parseCatalogParams({ vendor: "Acme" }), { digits: 2, pageSize: 2 });
    assert.equal(r.total, 1);
    assert.deepEqual(r.facets.vendors.map((v) => v.value).sort(), ["Acme", "Beta"]);
    assert.equal(r.facets.price?.min, 200);
    const page = runCatalog(all, parseCatalogParams({ page: "9" }), { digits: 2, pageSize: 2 });
    assert.equal(page.page, 2);
    assert.equal(page.products.length, 1);
  });
});

describe("variant helpers", () => {
  const vs = [
    { id: "1", stock: 3, opts: ["S", "Red"] },
    { id: "2", stock: 0, opts: ["S", "Blue"] },
    { id: "3", stock: 4, opts: ["M", "Blue"] },
  ];
  it("finds variant by selection", () => assert.equal(findVariant(vs, ["M", "Blue"])?.id, "3"));
  it("disables combos with no stock", () => {
    assert.equal(optionValueState(vs, true, 1, "Blue", ["S", null]).purchasable, false);
    assert.equal(optionValueState(vs, true, 1, "Blue", ["M", null]).purchasable, true);
    assert.equal(optionValueState(vs, true, 1, "Green", ["S", null]).exists, false);
    assert.equal(optionValueState(vs, false, 1, "Blue", ["S", null]).purchasable, true);
  });
  it("initial selection prefers requested then purchasable", () => {
    assert.equal(initialSelection(vs, true, "2")?.id, "2");
    assert.equal(initialSelection([vs[1], vs[2]], true)?.id, "3");
  });
  it("stock badges", () => {
    assert.equal(stockBadge({ stock: 2 }, true).kind, "low");
    assert.equal(stockBadge({ stock: 20 }, true).kind, "in");
    assert.equal(stockBadge({ stock: 0 }, true).kind, "out");
    assert.equal(stockBadge({ stock: 0, backorder: true }, true).kind, "backorder");
    assert.equal(stockBadge({ stock: 0 }, false).kind, "in");
  });
  it("max qty and discount", () => {
    assert.equal(maxQty({ stock: 3 }, true), 3);
    assert.equal(maxQty({ stock: 0, backorder: true }, true), 20);
    assert.equal(discountPercent(75, 100), 25);
    assert.equal(discountPercent(100, 100), 0);
  });
  it("eta parsing", () => {
    assert.deepEqual(parseEtaDays("3-5 business days"), [3, 5]);
    assert.deepEqual(parseEtaDays("2 days"), [2, 2]);
    assert.equal(parseEtaDays("Ships soon"), null);
    const r = etaDateRange("1-2 business days", new Date("2026-01-02T00:00:00Z")); // Friday
    assert.equal(r?.from.toISOString().slice(0, 10), "2026-01-05");
    assert.equal(r?.to.toISOString().slice(0, 10), "2026-01-06");
  });
});

describe("swatchColor", () => {
  it("maps names and hex", () => {
    assert.equal(swatchColor("Navy Blue"), "#2563eb");
    assert.equal(swatchColor("#ff0000"), "#ff0000");
    assert.equal(swatchColor("Paisley"), null);
    assert.equal(swatchColor("constructor"), null);
  });
});

import { buildProductJsonLd, majorString } from "./jsonld";
import { parseOptions } from "./options";

describe("jsonld + options", () => {
  it("builds offers, aggregate offer and rating", () => {
    const ld = buildProductJsonLd({
      title: "Tee", url: "https://x.test/products/tee", images: [], currency: "USD", digits: 2,
      variants: [{ id: "a", sku: "A", priceMinor: 1999, available: true }, { id: "b", sku: "B", priceMinor: 2999, available: false }],
      rating: { avg: 4.5, count: 3 },
    }) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    assert.equal(ld.offers.lowPrice, "19.99");
    assert.equal(ld.offers.offers[1].availability, "https://schema.org/OutOfStock");
    assert.equal(ld.aggregateRating.reviewCount, 3);
    assert.equal(majorString(500, 0), "500");
  });
  it("single variant gives Offer; no rating without reviews", () => {
    const ld = buildProductJsonLd({ title: "T", url: "https://x.test/p", images: [], currency: "INR", digits: 2, variants: [{ id: "a", sku: "A", priceMinor: 100, available: true }], rating: { avg: 0, count: 0 } }) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    assert.equal(ld.offers["@type"], "Offer");
    assert.equal(ld.aggregateRating, undefined);
  });
  it("parseOptions is tolerant and derives from variants", () => {
    assert.deepEqual(parseOptions([{ name: "Size", values: ["S", "M"] }], [{ option1: "M" }, { option1: "S" }]), [{ name: "Size", values: ["S", "M"] }]);
    assert.deepEqual(parseOptions("bad", [{ option1: "Red" }]), [{ name: "Option 1", values: ["Red"] }]);
    assert.deepEqual(parseOptions(null, []), []);
  });
});
