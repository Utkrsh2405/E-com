import test from "node:test";
import assert from "node:assert/strict";
import { checkProduct, summarize } from "./check";
import { detectColumn, detectMapping, validateMapping } from "./columns";
import { csvCell, neutralizeFormula, parseCsv, safeFilename, stringifyCsv } from "./csv";
import { groupRows, mapRows } from "./group";
import { buildTemplate, TEMPLATE_HEADERS } from "./templates";
import { DEFAULT_OPTIONS, type Lookups } from "./types";
import { htmlToText, normalizeTags, parseMoney } from "./values";

// ---------- CSV parser ----------
test("csv: quotes, escaped quotes, embedded newlines and delimiters", () => {
  const { rows } = parseCsv('a,b,c\r\n"x, y","he said ""hi""","line1\nline2"\r\n');
  assert.deepEqual(rows, [["a", "b", "c"], ["x, y", 'he said "hi"', "line1\nline2"]]);
});
test("csv: BOM, semicolon delimiter, CR-only line ends, blank lines skipped", () => {
  const { rows, delimiter } = parseCsv("﻿a;b\r1;2\r\r3;4");
  assert.equal(delimiter, ";");
  assert.deepEqual(rows, [["a", "b"], ["1", "2"], ["3", "4"]]);
});
test("csv: tab delimiter and trailing empty field", () => {
  assert.deepEqual(parseCsv("a\tb\n1\t").rows, [["a", "b"], ["1", ""]]);
});
test("csv: unterminated quote is reported; row cap truncates", () => {
  assert.equal(parseCsv('a,b\n"oops,2').unterminatedQuote, true);
  const big = parseCsv("h\n" + Array.from({ length: 50 }, (_, i) => String(i)).join("\n"), { maxRows: 10 });
  assert.equal(big.truncated, true);
  assert.equal(big.rows.length, 10);
});
test("csv: quote in the middle of an unquoted field is literal", () => {
  assert.deepEqual(parseCsv('5" pipe,ok').rows, [['5" pipe', "ok"]]);
});
test("csv: round trip with stringify", () => {
  const data = [["h1", "h2"], ['a"b', "c,d"], ["line\nbreak", ""]];
  assert.deepEqual(parseCsv(stringifyCsv(data)).rows, data);
});
test("csv: formula injection is neutralized, numbers are not", () => {
  for (const s of ["=1+1", "+cmd|' /C calc'!A0", "-2+3", "@SUM(A1)", "\t=1", "\r=1"]) assert.ok(neutralizeFormula(s).startsWith("'"), s);
  assert.equal(neutralizeFormula("-5"), "-5");
  assert.equal(neutralizeFormula("+91.5"), "+91.5");
  assert.equal(csvCell("=HYPERLINK(\"x\")"), "\"'=HYPERLINK(\"\"x\"\")\"");
  assert.equal(csvCell(-3), "-3");
});
test("csv: safe filenames", () => {
  assert.equal(safeFilename('../../etc/pass"wd.csv'), "etc-pass-wd.csv");
});

// ---------- columns ----------
test("columns: Shopify headers and market columns are detected", () => {
  assert.equal(detectColumn("Body (HTML)"), "body");
  assert.equal(detectColumn("Variant Grams"), "weight");
  assert.equal(detectColumn("Cost per item"), "cost");
  assert.equal(detectColumn("Image Alt Text"), "imageAlt");
  assert.equal(detectColumn("Price usa"), "price:usa");
  assert.equal(detectColumn("Price <eu-west>"), "price:eu-west");
  assert.equal(detectColumn("Compare At usa"), "compare:usa");
  assert.equal(detectColumn("Variant Compare At Price"), "compare");
  assert.equal(detectColumn("Random thing"), "");
});
test("columns: a field maps to its first column only; mapping validation", () => {
  assert.deepEqual(detectMapping(["Title", "Name"]), ["title", ""]);
  assert.equal(validateMapping(["title", "title"], 2), null);
  assert.equal(validateMapping(["title", "nope"], 2), null);
  assert.equal(validateMapping(["title"], 2), null);
  assert.deepEqual(validateMapping(["title", "price:usa", ""], 3), ["title", "price:usa", ""]);
});

// ---------- values ----------
test("values: money parsing", () => {
  assert.equal(parseMoney("1,299.50"), 129950);
  assert.equal(parseMoney("Rs. 499"), 49900);
  assert.equal(parseMoney("$12"), 1200);
  assert.equal(parseMoney("1000", "JPY"), 1000);
  assert.equal(parseMoney(""), null);
  assert.equal(parseMoney("abc"), undefined);
  assert.equal(parseMoney("-5"), undefined);
  assert.equal(parseMoney("99999999999"), undefined);
});
test("values: tags and html", () => {
  assert.deepEqual(normalizeTags(" Summer, summer ,Sale,, new  arrival"), ["Summer", "Sale", "new arrival"]);
  assert.equal(htmlToText("<p>Hi<script>alert(1)</script></p><br>there &amp; <b>you</b>"), "Hi\n\nthere & you");
});

// ---------- grouping ----------
const MAP = ["handle", "title", "vendor", "opt1Name", "opt1Value", "opt2Name", "opt2Value", "sku", "price", "compare", "qty", "imageSrc", "collection", "tags"] as const;
const grp = (rows: string[][], marketCurrency = new Map<string, string>()) =>
  groupRows(mapRows(rows, [...MAP] as never), { marketCurrency, mapping: [...MAP] as never });

test("group: rows with the same handle become variants of one product", () => {
  const { drafts } = grp([
    ["tee", "Tee", "Acme", "Size", "S", "Color", "Black", "TEE-S-B", "799", "999", "5", "", "mens, new", "a, b"],
    ["tee", "", "", "", "M", "", "Black", "TEE-M-B", "799", "", "7", "", "", ""],
    ["tee", "", "", "", "", "", "", "", "", "", "", "https://cdn.example.com/a.jpg", "", ""],
  ]);
  assert.equal(drafts.length, 1);
  const d = drafts[0];
  assert.equal(d.variants.length, 2);
  assert.deepEqual(d.optionNames, ["Size", "Color", null]);
  assert.equal(d.variants[0].pricePaise, 79900);
  assert.equal(d.variants[0].comparePaise, 99900);
  assert.equal(d.images.length, 1);
  assert.deepEqual(d.collections, ["mens", "new"]);
  assert.deepEqual(d.tags, ["a", "b"]);
  assert.equal(d.issues.filter((i) => i.level === "error").length, 0);
});
test("group: a titled row without a handle starts a product with a slug from the title", () => {
  const { drafts } = grp([["", "Blue Mug!", "", "", "", "", "", "MUG1", "10", "", "", "", "", ""]]);
  assert.equal(drafts[0].handle, "blue-mug");
});
test("group: blank handle+title continues previous product", () => {
  const { drafts } = grp([
    ["a", "A", "", "Size", "S", "", "", "A-S", "1", "", "", "", "", ""],
    ["", "", "", "", "M", "", "", "A-M", "1", "", "", "", "", ""],
  ]);
  assert.equal(drafts.length, 1);
  assert.equal(drafts[0].variants.length, 2);
});
test("group: validation rules produce line-numbered errors", () => {
  const { drafts } = grp([
    ["a", "A", "", "Size", "S", "", "", "DUP", "abc", "", "-3", "", "", ""], // bad price, negative stock (line 2)
    ["a", "", "", "", "S", "", "", "DUP", "5", "", "", "", "", ""], // dup option combo + dup sku (line 3)
    ["a", "", "", "", "", "", "", "X", "5", "", "", "", "", ""], // option mismatch (line 4)
    ["b", "", "", "", "", "", "", "B", "5", "", "", "", "", ""], // missing title (line 5)
    ["c", "C", "", "", "", "", "", "C1", "10", "20", "1", "http://insecure.example.com/x.png", "", ""],
    ["d", "D", "", "", "", "", "", "D1", "10", "5", "1", "", "", ""], // compare < price (warning)
  ]);
  const codes = (h: string) => drafts.find((d) => d.handle === h)!.issues.map((i) => `${i.line}:${i.code}`);
  assert.ok(codes("a").includes("2:bad-price"));
  assert.ok(codes("a").includes("2:negative-stock"));
  assert.ok(codes("a").includes("3:duplicate-sku-in-file"));
  assert.ok(codes("a").includes("3:duplicate-variant"));
  assert.ok(codes("a").includes("4:option-mismatch"));
  assert.ok(codes("b").includes("5:missing-title"));
  assert.ok(codes("c").includes("6:bad-image-url"));
  assert.ok(codes("d").includes("7:compare-not-higher"));
  assert.equal(drafts.find((d) => d.handle === "d")!.issues.some((i) => i.level === "error"), false);
});
test("group: more than 6 images and SSRF-ish image urls are warnings, not errors", () => {
  const rows: string[][] = [["p", "P", "", "", "", "", "", "P1", "1", "", "", "https://img.example.com/0.png", "", ""]];
  for (let i = 1; i < 9; i++) rows.push(["p", "", "", "", "", "", "", "", "", "", "", `https://img.example.com/${i}.png`, "", ""]);
  rows.push(["p", "", "", "", "", "", "", "", "", "", "", "https://127.0.0.1/a.png", "", ""]);
  rows.push(["p", "", "", "", "", "", "", "", "", "", "", "https://169.254.169.254/latest/meta-data", "", ""]);
  const d = grp(rows).drafts[0];
  assert.equal(d.images.length, 6);
  assert.ok(d.issues.every((i) => i.level === "warning"));
  assert.ok(d.issues.some((i) => i.code === "bad-image-url"));
});
test("group: market price columns need a known market", () => {
  const mapping = ["handle", "title", "price", "price:usa", "price:zz"] as never;
  const r = groupRows(mapRows([["a", "A", "100", "12.5", "1"]], mapping), { marketCurrency: new Map([["usa", "USD"]]), mapping });
  assert.equal(r.drafts[0].variants[0].marketPrices.usa.pricePaise, 1250);
  assert.ok(r.fileIssues.some((i) => i.code === "unknown-market"));
});

// ---------- DB-dependent checks (pure with lookups) ----------
const lookups = (over: Partial<Lookups> = {}): Lookups => ({
  productsBySlug: new Map(),
  skuOwner: new Map(),
  pidOwner: new Map(),
  productsByPid: new Map(),
  collections: new Map([["mens", "c1"]]),
  marketCurrency: new Map(),
  ...over,
});
const one = (cells: string[]) => grp([cells]).drafts[0];

test("check: new product is created, existing is updated, modes are honoured", () => {
  const d = one(["tee", "Tee", "", "", "", "", "", "T1", "10", "", "1", "", "mens, kids", ""]);
  const created = checkProduct(d, lookups(), DEFAULT_OPTIONS);
  assert.equal(created.action, "create");
  assert.deepEqual(created.collectionIds, ["c1"]);
  assert.deepEqual(created.missingCollections, ["kids"]);
  assert.equal(created.blocked, false);

  const lk = lookups({ productsBySlug: new Map([["tee", { id: "p1", pid: null }]]), skuOwner: new Map([["t1", { productId: "p1", slug: "tee" }]]) });
  assert.equal(checkProduct(d, lk, DEFAULT_OPTIONS).action, "update");
  assert.equal(checkProduct(d, lk, { ...DEFAULT_OPTIONS, mode: "skip" }).action, "skip");
  assert.equal(checkProduct(d, lk, { ...DEFAULT_OPTIONS, mode: "create" }).blocked, true);
});
test("check: SKU owned by another product is an error; match by SKU finds the product", () => {
  const d = one(["new-handle", "Tee", "", "", "", "", "", "T1", "10", "", "", "", "", ""]);
  const other = lookups({ skuOwner: new Map([["t1", { productId: "p9", slug: "other" }]]), productsBySlug: new Map([["new-handle", { id: "p1", pid: null }]]) });
  const r = checkProduct(d, other, DEFAULT_OPTIONS);
  assert.equal(r.blocked, true);
  assert.ok(r.draft.issues.some((i) => i.code === "duplicate-sku-in-db"));

  const bySku = lookups({ skuOwner: new Map([["t1", { productId: "p9", slug: "other" }]]) });
  const m = checkProduct(d, bySku, DEFAULT_OPTIONS);
  assert.equal(m.action, "update");
  assert.equal(m.existingId, "p9");
  assert.equal(m.blocked, false);
});
test("check: missing price blocks new variants only; title optional on update", () => {
  const d = one(["x", "", "", "", "", "", "", "S1", "", "", "", "", "", ""]);
  assert.ok(checkProduct(d, lookups(), DEFAULT_OPTIONS).blocked);
  const lk = lookups({ productsBySlug: new Map([["x", { id: "p", pid: null }]]), skuOwner: new Map([["s1", { productId: "p", slug: "x" }]]) });
  assert.equal(checkProduct(d, lk, DEFAULT_OPTIONS).blocked, false);
});
test("check: summary counts", () => {
  const ok = checkProduct(one(["a", "A", "", "", "", "", "", "A1", "1", "", "", "", "", ""]), lookups(), DEFAULT_OPTIONS);
  const bad = checkProduct(one(["b", "B", "", "", "", "", "", "B1", "zz", "", "", "", "", ""]), lookups(), DEFAULT_OPTIONS);
  const s = summarize([ok, bad]);
  assert.equal(s.products, 2);
  assert.equal(s.toCreate, 1);
  assert.equal(s.blocked, 1);
  assert.ok(s.errors >= 1);
});

// ---------- templates ----------
test("templates: the sample parses and imports cleanly; headers are all auto-detected", () => {
  const sample = parseCsv(buildTemplate("sample", ["usa"]));
  const headers = sample.rows[0];
  const mapping = detectMapping(headers);
  assert.equal(mapping.filter(Boolean).length, headers.length);
  const { drafts, fileIssues } = groupRows(mapRows(sample.rows.slice(1), mapping), { marketCurrency: new Map([["usa", "USD"]]), mapping });
  assert.equal(drafts.length, 2);
  assert.equal(drafts[0].variants.length, 4);
  assert.equal(fileIssues.length, 0);
  assert.equal(drafts.flatMap((d) => d.issues).filter((i) => i.level === "error").length, 0);
  assert.deepEqual(parseCsv(buildTemplate("full")).rows[0], TEMPLATE_HEADERS);
});
