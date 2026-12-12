import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_CHILDREN, findBlock, flatten, type Block } from "@/components/blocks/tree";
import {
  PALETTE,
  addElement,
  adjustColumns,
  classifyZone,
  deleteElement,
  deleteMany,
  duplicateElement,
  duplicateMany,
  finishDesign,
  indentElement,
  moveElement,
  moveMany,
  nudge,
  outdentElement,
  resolveCellDrop,
  resolveDrop,
  setGap,
  setProp,
  setStyleProp,
} from "./model";

const leaf = (id: string, type = "Heading"): Block => ({ id, type, props: {} });
const sec = (id: string, children: Block[] = []): Block => ({ id, type: "Section", props: {}, children });
const kids = (t: Block[], id: string) => (findBlock(t, id)?.children ?? []).map((b) => b.id);
const base = (): Block[] => [sec("b_r", [leaf("b_1"), leaf("b_2"), sec("b_c", [leaf("b_3")])])];

test("palette keys are unique", () => {
  const keys = PALETTE.map((p) => p.key);
  assert.equal(new Set(keys).size, keys.length);
});

test("resolveDrop: before/after/inside", () => {
  const t = base();
  assert.deepEqual(resolveDrop(t, "b_2", "before"), { parentId: "b_r", index: 1 });
  assert.deepEqual(resolveDrop(t, "b_2", "after"), { parentId: "b_r", index: 2 });
  assert.deepEqual(resolveDrop(t, "b_c", "inside"), { parentId: "b_c", index: 1 });
  assert.deepEqual(resolveDrop(t, "b_r", "before"), { parentId: "b_r", index: 3 });
  assert.deepEqual(resolveDrop(t, "b_1", "inside"), { parentId: "b_r", index: 1 });
  assert.equal(resolveDrop(t, "nope", "after"), null);
});

test("addElement defaults to the end of the root and enforces caps", () => {
  const r = addElement(base(), leaf("b_n", "Button"), null);
  assert.ok(r.ok);
  if (r.ok) assert.equal(kids(r.tree, "b_r").at(-1), "b_n");
  const full = [sec("b_r", Array.from({ length: MAX_CHILDREN }, (_, i) => leaf(`b_f${i}`)))];
  assert.equal(addElement(full, leaf("b_x"), null).ok, false);
});

test("addElement rejects dropping into a leaf and too-deep nesting", () => {
  assert.equal(addElement(base(), leaf("b_y"), { parentId: "b_1", index: 0 }).ok, false);
  const deep = [sec("b_r", [sec("b_c", [sec("b_d")])])];
  assert.equal(addElement(deep, leaf("b_z"), { parentId: "b_d", index: 0 }).ok, false);
});

test("moveElement within the same list uses the pre-lift index", () => {
  const t = base();
  const r = moveElement(t, "b_1", { parentId: "b_r", index: 2 });
  assert.ok(r.ok);
  if (r.ok) assert.deepEqual(kids(r.tree, "b_r"), ["b_2", "b_1", "b_c"]);
  const into = moveElement(t, "b_1", { parentId: "b_c", index: 0 });
  assert.ok(into.ok);
  if (into.ok) assert.deepEqual(kids(into.tree, "b_c"), ["b_1", "b_3"]);
});

test("cannot move root or a container into itself", () => {
  const t = base();
  assert.equal(moveElement(t, "b_r", { parentId: "b_c", index: 0 }).ok, false);
  assert.equal(moveElement(t, "b_c", { parentId: "b_c", index: 0 }).ok, false);
});

test("nudge swaps siblings and stops at the edges", () => {
  const t = base();
  const down = nudge(t, "b_1", 1);
  assert.ok(down.ok);
  if (down.ok) assert.deepEqual(kids(down.tree, "b_r"), ["b_2", "b_1", "b_c"]);
  assert.equal(nudge(t, "b_1", -1).ok, false);
  assert.equal(nudge(t, "b_c", 1).ok, false);
});

test("indent / outdent", () => {
  const t = base();
  const ind = indentElement(t, "b_2");
  assert.ok(ind.ok);
  if (ind.ok) {
    assert.deepEqual(kids(ind.tree, "b_c"), ["b_3", "b_2"]);
    const out = outdentElement(ind.tree, "b_2");
    assert.ok(out.ok);
    if (out.ok) assert.deepEqual(kids(out.tree, "b_r"), ["b_1", "b_c", "b_2"]);
  }
  assert.equal(indentElement(t, "b_1").ok, false);
  assert.equal(outdentElement(t, "b_1").ok, false);
});

test("duplicate and delete protect the root", () => {
  const t = base();
  const d = duplicateElement(t, "b_c");
  assert.ok(d.ok);
  if (d.ok) assert.equal(flatten(d.tree).length, flatten(t).length + 2);
  assert.equal(duplicateElement(t, "b_r").ok, false);
  assert.equal(deleteElement(t, "b_r"), t);
  assert.equal(findBlock(deleteElement(t, "b_c"), "b_3"), null);
});

test("setProp / setStyleProp are immutable", () => {
  const t = base();
  const a = setProp(t, "b_1", "text", "Hi");
  assert.equal(findBlock(a, "b_1")?.props.text, "Hi");
  assert.equal(findBlock(t, "b_1")?.props.text, undefined);
  const b = setStyleProp(setStyleProp(a, "b_1", "paddingY", "lg"), "b_1", "paddingY", undefined);
  assert.deepEqual(findBlock(b, "b_1")?.props.style, {});
});

test("classifyZone: thirds for containers, halves for leaves", () => {
  assert.equal(classifyZone(0.1, true), "before");
  assert.equal(classifyZone(0.5, true), "inside");
  assert.equal(classifyZone(0.9, true), "after");
  assert.equal(classifyZone(0.6, false), "after");
  assert.equal(classifyZone(0.49, false), "before");
  assert.equal(classifyZone(-1, true), "before");
  assert.equal(classifyZone(2, true), "after");
});

test("resolveCellDrop targets a specific column, clamped to range", () => {
  const t = base();
  assert.deepEqual(resolveCellDrop(t, "b_c", 0), { parentId: "b_c", index: 0 });
  assert.deepEqual(resolveCellDrop(t, "b_c", 5), { parentId: "b_c", index: 1 });
  assert.deepEqual(resolveCellDrop(t, "b_c", -5), { parentId: "b_c", index: 0 });
  assert.equal(resolveCellDrop(t, "b_1", 0), null);
  assert.equal(resolveCellDrop(t, "nope", 0), null);
});

test("adjustColumns clamps to 1..6", () => {
  const t = base();
  assert.equal(findBlock(adjustColumns(t, "b_c", 10), "b_c")?.props.columns, 6);
  assert.equal(findBlock(adjustColumns(t, "b_c", -10), "b_c")?.props.columns, 1);
  assert.equal(findBlock(adjustColumns(t, "b_c", 1), "b_c")?.props.columns, 3);
});

test("setGap clamps to 0..96", () => {
  const t = base();
  assert.equal(findBlock(setGap(t, "b_c", 500), "b_c")?.props.gap, 96);
  assert.equal(findBlock(setGap(t, "b_c", -5), "b_c")?.props.gap, 0);
});

test("deleteMany removes all given ids but protects the root", () => {
  const t = base();
  const next = deleteMany(t, ["b_1", "b_2", "b_r"]);
  assert.deepEqual(kids(next, "b_r"), ["b_c"]);
});

test("duplicateMany duplicates each id, skipping the root", () => {
  const t = base();
  const r = duplicateMany(t, ["b_1", "b_r", "b_2"]);
  assert.ok(r.ok);
  if (r.ok) {
    assert.equal(r.newIds?.length, 2);
    assert.equal(kids(r.tree, "b_r").length, 5);
  }
});

test("moveMany places ids at consecutive indices in order", () => {
  const t = base();
  const r = moveMany(t, ["b_2", "b_1"], { parentId: "b_c", index: 0 });
  assert.ok(r.ok);
  if (r.ok) assert.deepEqual(kids(r.tree, "b_c"), ["b_2", "b_1", "b_3"]);
});

test("finishDesign needs content, names the section, and refreshes ids", () => {
  assert.equal(finishDesign([sec("b_r")], "x").ok, false);
  const r = finishDesign(base(), "  Promo  ");
  assert.ok(r.ok);
  if (r.ok) {
    assert.equal(r.name, "Promo");
    assert.equal(r.blocks[0].props.label, "Promo");
    assert.notEqual(r.blocks[0].id, "b_r");
  }
});
