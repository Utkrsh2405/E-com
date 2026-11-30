import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MAX_CHILDREN,
  MAX_TOTAL_BLOCKS,
  canContain,
  countBlocks,
  duplicateBlock,
  findBlock,
  findParent,
  flatten,
  insertBlock,
  mapBlock,
  moveBlock,
  newId,
  removeBlock,
  type Block,
} from "./tree";

const leaf = (id: string, type = "Heading"): Block => ({ id, type, props: {} });
const sec = (id: string, children: Block[] = []): Block => ({ id, type: "Section", props: {}, children });
const ids = (t: Block[]) => flatten(t).map((b) => b.id);

const sample = (): Block[] => [sec("b_a", [leaf("b_a1"), sec("b_a2", [leaf("b_a21")])]), leaf("b_b"), sec("b_c")];

test("find / parent / flatten / count", () => {
  const t = sample();
  assert.deepEqual(ids(t), ["b_a", "b_a1", "b_a2", "b_a21", "b_b", "b_c"]);
  assert.equal(countBlocks(t), 6);
  assert.equal(findBlock(t, "b_a21")?.id, "b_a21");
  assert.equal(findBlock(t, "nope"), null);
  assert.equal(findParent(t, "b_a21")?.id, "b_a2");
  assert.equal(findParent(t, "b_b"), null);
});

test("canContain: only containers hold children", () => {
  assert.equal(canContain("Section", "Heading"), true);
  assert.equal(canContain("Section", "Section"), true);
  assert.equal(canContain("Heading", "Text"), false);
  assert.equal(canContain("Columns", "Text"), false);
});

test("insertBlock: index clamping, parent rules, duplicate ids", () => {
  const t = sample();
  const r = insertBlock(t, "b_c", 99, leaf("b_n"));
  assert.ok(r.ok);
  if (r.ok) assert.deepEqual(findBlock(r.tree, "b_c")?.children?.map((b) => b.id), ["b_n"]);
  const top = insertBlock(t, null, 0, leaf("b_top"));
  assert.ok(top.ok && top.tree[0].id === "b_top");
  assert.equal(insertBlock(t, "b_b", 0, leaf("b_x")).ok, false); // leaf cannot hold children
  assert.equal(insertBlock(t, "missing", 0, leaf("b_x")).ok, false);
  assert.equal(insertBlock(t, null, 0, leaf("b_b")).ok, false); // duplicate id
  // original untouched (immutable)
  assert.equal(countBlocks(t), 6);
});

test("insertBlock: depth cap (3) and child cap (12)", () => {
  const t = sample(); // b_a (1) > b_a2 (2) > b_a21 (3)
  assert.equal(insertBlock(t, "b_a21", 0, leaf("b_x")).ok, false); // b_a21 is a leaf anyway
  const deep: Block[] = [sec("b_1", [sec("b_2", [sec("b_3")])])];
  assert.equal(insertBlock(deep, "b_3", 0, leaf("b_x")).ok, false); // would be depth 4
  assert.equal(insertBlock(deep, "b_2", 0, leaf("b_x")).ok, true); // depth 3
  const full: Block[] = [sec("b_f", Array.from({ length: MAX_CHILDREN }, (_, i) => leaf(`b_k${i}`)))];
  assert.equal(insertBlock(full, "b_f", 0, leaf("b_over")).ok, false);
  // inserting a subtree that is too tall at top level is rejected
  const tall = sec("b_t1", [sec("b_t2", [sec("b_t3", [leaf("b_t4")])])]);
  assert.equal(insertBlock([], null, 0, tall).ok, false);
});

test("insertBlock: total block cap", () => {
  const tree: Block[] = Array.from({ length: MAX_TOTAL_BLOCKS }, (_, i) => leaf(`b_${i}`));
  assert.equal(insertBlock(tree, null, 0, leaf("b_more")).ok, false);
  assert.equal(insertBlock(tree.slice(1), null, 0, leaf("b_more")).ok, true);
});

test("moveBlock: reorder, reparent, into own descendant rejected", () => {
  const t = sample();
  const m = moveBlock(t, "b_a1", "b_c", 0);
  assert.ok(m.ok);
  if (m.ok) {
    assert.deepEqual(findBlock(m.tree, "b_c")?.children?.map((b) => b.id), ["b_a1"]);
    assert.deepEqual(findBlock(m.tree, "b_a")?.children?.map((b) => b.id), ["b_a2"]);
    assert.equal(countBlocks(m.tree), 6);
  }
  assert.equal(moveBlock(t, "b_a", "b_a2", 0).ok, false); // into own descendant
  assert.equal(moveBlock(t, "b_a", "b_a", 0).ok, false); // into itself
  assert.equal(moveBlock(t, "b_a", "b_b", 0).ok, false); // leaf target
  assert.equal(moveBlock(t, "nope", null, 0).ok, false);
  // top-level reorder: lift out then insert at index
  const re = moveBlock(t, "b_a", null, 2);
  assert.ok(re.ok && re.tree.map((b) => b.id).join() === "b_b,b_c,b_a");
  // depth: moving b_a (height 3) under b_c (depth 1) would be depth 4
  assert.equal(moveBlock(t, "b_a", "b_c", 0).ok, false);
});

test("removeBlock / mapBlock", () => {
  const t = sample();
  assert.deepEqual(ids(removeBlock(t, "b_a2")), ["b_a", "b_a1", "b_b", "b_c"]);
  assert.equal(removeBlock(t, "zzz").length, 3);
  const m = mapBlock(t, "b_a21", (b) => ({ ...b, props: { text: "x" } }));
  assert.equal(findBlock(m, "b_a21")?.props.text, "x");
  assert.equal(findBlock(t, "b_a21")?.props.text, undefined);
  assert.equal(mapBlock(t, "zzz", (b) => b), t);
});

test("duplicateBlock: deep copy with fresh ids placed after the original", () => {
  const t = sample();
  const r = duplicateBlock(t, "b_a");
  assert.ok(r.ok);
  if (r.ok) {
    assert.equal(r.tree.length, 4);
    assert.equal(countBlocks(r.tree), 10);
    assert.equal(new Set(ids(r.tree)).size, 10);
    assert.equal(r.tree[1].id, r.newId);
    assert.equal(r.tree[1].children?.length, 2);
  }
  assert.equal(duplicateBlock(t, "nope").ok, false);
});

test("newId matches the block id format and is unique", () => {
  const set = new Set(Array.from({ length: 500 }, () => newId()));
  assert.equal(set.size, 500);
  for (const id of set) assert.match(id, /^b_[A-Za-z0-9_-]{1,62}$/);
});
