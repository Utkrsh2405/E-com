import assert from "node:assert/strict";
import { test } from "node:test";
import { CsvError, parseCsv, safeCell, toCsv, unsafeCell } from "./csv";
import { planPriceImport } from "./import-plan";

test("csv: quotes, commas, newlines, CRLF, BOM, blank lines", () => {
  const rows = parseCsv('﻿a,b,c\r\n"x,1","he said ""hi""","line\nbreak"\r\n\r\n1,2,3');
  assert.deepEqual(rows, [["a", "b", "c"], ["x,1", 'he said "hi"', "line\nbreak"], ["1", "2", "3"]]);
  assert.throws(() => parseCsv('a,"oops'), CsvError);
  assert.throws(() => parseCsv("x".repeat(2_000_001)), CsvError);
});

test("csv: formula injection guard round-trips", () => {
  assert.equal(safeCell("=cmd()"), "'=cmd()");
  assert.equal(safeCell("+1"), "'+1");
  assert.equal(safeCell("SKU-1"), "SKU-1");
  assert.equal(unsafeCell("'=cmd()"), "=cmd()");
  assert.equal(unsafeCell("'normal"), "'normal");
  assert.equal(toCsv([["=1+1", 'a"b', "c,d"]], [0]), `'=1+1,"a""b","c,d"\r\n`);
});

const markets = [
  { id: "m1", handle: "india", currency: "INR", isPrimary: true },
  { id: "m2", handle: "usa", currency: "USD", isPrimary: false },
  { id: "m3", handle: "japan", currency: "JPY", isPrimary: false },
];
const variantsBySku = new Map([["A1", { id: "v1", sku: "A1" }], ["B2", { id: "v2", sku: "B2" }]]);
const existing = new Map([["v1:m2", { pricePaise: 1000, comparePaise: null }], ["v2:m2", { pricePaise: 500, comparePaise: 900 }]]);

test("import plan: create/update/unchanged/remove/errors", () => {
  const csv = [
    "sku,market,price,compare_price",
    "A1,usa,10.00,", // unchanged
    "B2,usa,,", // remove
    "A1,japan,1800,2500", // create
    "A1,india,5,", // primary -> error
    "ZZ,usa,5,", // unknown sku
    "A1,mars,5,", // unknown market
    "B2,japan,12.5,", // bad decimals for JPY
    "B2,japan,100,50", // compare <= price
    "A1,japan,1900,", // duplicate in file
  ].join("\n");
  const plan = planPriceImport(csv, { markets, variantsBySku, existing });
  assert.deepEqual(plan.items.map((i) => i.action), ["unchanged", "remove", "create", "error", "error", "error", "error", "error", "error"]);
  assert.equal(plan.items[2].newPrice, 1800);
  assert.equal(plan.items[2].newCompare, 2500);
  assert.equal(plan.counts.error, 6);
});

test("import plan: update detection and header validation", () => {
  const upd = planPriceImport("SKU,Market,Price\nA1,usa,11", { markets, variantsBySku, existing });
  assert.equal(upd.items[0].action, "update");
  assert.equal(upd.items[0].oldPrice, 1000);
  assert.equal(upd.items[0].newPrice, 1100);
  assert.ok(planPriceImport("sku,price\nA1,1", { markets, variantsBySku, existing }).fatal);
  assert.ok(planPriceImport("sku,market,price", { markets, variantsBySku, existing }).fatal);
});
