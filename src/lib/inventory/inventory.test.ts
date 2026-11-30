import test from "node:test";
import assert from "node:assert/strict";
import { applyPlan, planAdjust, MAX_QTY } from "./adjust";
import { csvCell, parseStockCsv } from "./csv";
import { parseInventoryParams, parseLowStock } from "./params";

test("planAdjust validates quantity and mode", () => {
  assert.deepEqual(planAdjust("add", 5, false), { ok: true, mode: "delta", delta: 5 });
  assert.deepEqual(planAdjust("subtract", 5, false), { ok: true, mode: "delta", delta: -5 });
  assert.deepEqual(planAdjust("set", 0, false), { ok: true, mode: "set", target: 0 });
  assert.equal(planAdjust("set", -1, false).ok, false);
  assert.equal(planAdjust("set", -1, true).ok, true); // backorder variants may go negative
  assert.equal(planAdjust("add", -3, true).ok, false); // add/subtract take positive numbers
  assert.equal(planAdjust("add", 1.5, false).ok, false);
  assert.equal(planAdjust("add", MAX_QTY + 1, false).ok, false);
  assert.equal(planAdjust("add", Number.NaN, false).ok, false);
});

test("applyPlan guards: stock never goes negative unless backorder allowed", () => {
  const sub = planAdjust("subtract", 5, false);
  assert.ok(sub.ok);
  if (!sub.ok) return;
  assert.equal(applyPlan(sub, 3, false), null);
  assert.deepEqual(applyPlan(sub, 5, false), { before: 5, after: 0, delta: -5 });
  assert.deepEqual(applyPlan(sub, 3, true), { before: 3, after: -2, delta: -5 });
  const set = planAdjust("set", 10, false);
  assert.ok(set.ok);
  if (set.ok) assert.deepEqual(applyPlan(set, 4, false), { before: 4, after: 10, delta: 6 });
});

test("parseStockCsv: formats, header, errors, duplicates (last wins)", () => {
  const r = parseStockCsv("sku,qty\nA-1,10\nB-2;5\nC-3\t0\nbad\nD-4,x\nA-1,12\n\n E-5 , -2 ");
  assert.deepEqual(r.rows.map((x) => [x.sku, x.qty]), [["A-1", 12], ["B-2", 5], ["C-3", 0], ["E-5", -2]]);
  assert.deepEqual(r.duplicates, ["A-1"]);
  assert.equal(r.errors.length, 2);
  assert.equal(r.errors[0].line, 5);
  assert.equal(parseStockCsv("A,99999999999").errors.length, 1);
  assert.equal(parseStockCsv("A,1.5").errors.length, 1);
  assert.equal(parseStockCsv("").rows.length, 0);
});

test("parseStockCsv caps rows", () => {
  const text = Array.from({ length: 2100 }, (_, i) => `S${i},1`).join("\n");
  const r = parseStockCsv(text);
  assert.equal(r.rows.length, 2000);
  assert.ok(r.errors.length >= 1);
});

test("csvCell neutralises formula injection and quotes", () => {
  assert.equal(csvCell("=SUM(A1)"), "'=SUM(A1)");
  assert.equal(csvCell("+1"), "'+1");
  assert.equal(csvCell("@x"), "'@x");
  assert.equal(csvCell('a,"b"'), '"a,""b"""');
  assert.equal(csvCell(null), "");
  assert.equal(csvCell(5), "5");
});

test("parseInventoryParams never throws and clamps", () => {
  const d = parseInventoryParams({});
  assert.deepEqual(d, { q: "", view: "all", page: 1, size: 50 });
  const p = parseInventoryParams({ q: "x".repeat(500), view: "nope", page: "-4", size: "7" });
  assert.equal(p.q, "");
  assert.equal(p.view, "all");
  assert.equal(p.page, 1);
  assert.equal(p.size, 50);
  assert.equal(parseInventoryParams({ view: ["low"], page: "3", size: "100" }).view, "low");
});

test("parseLowStock falls back to 5", () => {
  assert.equal(parseLowStock(undefined), 5);
  assert.equal(parseLowStock({ lowStock: 12 }), 12);
  assert.equal(parseLowStock({ lowStock: -1 }), 5);
  assert.equal(parseLowStock({ lowStock: "x" }), 5);
});
