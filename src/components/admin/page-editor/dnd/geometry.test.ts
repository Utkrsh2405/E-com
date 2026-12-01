import assert from "node:assert/strict";
import { test } from "node:test";
import type { Block } from "@/components/blocks/tree";
import { applyDrop, classifyRow, spotFor } from "./geometry";

const b = (id: string, type = "Heading", children?: Block[]): Block => ({ id, type, props: {}, ...(children ? { children } : {}) });
const tree = () => [b("b_a"), b("b_s", "Section", [b("b_c1"), b("b_c2")]), b("b_z")];

test("spotFor before/after/inside", () => {
  assert.deepEqual(spotFor(tree(), "b_z", "before"), { parentId: null, index: 2 });
  assert.deepEqual(spotFor(tree(), "b_c1", "after"), { parentId: "b_s", index: 1 });
  assert.deepEqual(spotFor(tree(), "b_s", "inside"), { parentId: "b_s", index: 2 });
});

test("classifyRow zones", () => {
  assert.equal(classifyRow(1, 0, 20, true), "before");
  assert.equal(classifyRow(10, 0, 20, true), "inside");
  assert.equal(classifyRow(19, 0, 20, true), "after");
  assert.equal(classifyRow(5, 0, 20, false), "before");
});

test("move down within the same list keeps the intended slot", () => {
  const r = applyDrop(tree(), { parentId: null, index: 3 }, { kind: "move", ids: ["b_a"] });
  assert.ok(r.ok);
  if (r.ok) assert.deepEqual(r.tree.map((x) => x.id), ["b_s", "b_z", "b_a"]);
});

test("re-parent into a container and out again", () => {
  const r = applyDrop(tree(), { parentId: "b_s", index: 1 }, { kind: "move", ids: ["b_z"] });
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.deepEqual(r.tree[1].children?.map((x) => x.id), ["b_c1", "b_z", "b_c2"]);
  const out = applyDrop(r.tree, { parentId: null, index: 0 }, { kind: "move", ids: ["b_c2"] });
  assert.ok(out.ok);
  if (out.ok) assert.equal(out.tree[0].id, "b_c2");
});

test("cannot move a container into itself", () => {
  const r = applyDrop(tree(), { parentId: "b_s", index: 0 }, { kind: "move", ids: ["b_s"] });
  assert.equal(r.ok, false);
});

test("insert rejects non-containers as parents", () => {
  const r = applyDrop(tree(), { parentId: "b_a", index: 0 }, { kind: "insert", blocks: [b("b_n")] });
  assert.equal(r.ok, false);
});

test("insert multiple blocks keeps order", () => {
  const r = applyDrop(tree(), { parentId: null, index: 1 }, { kind: "insert", blocks: [b("b_n1"), b("b_n2")] });
  assert.ok(r.ok);
  if (r.ok) assert.deepEqual(r.tree.map((x) => x.id), ["b_a", "b_n1", "b_n2", "b_s", "b_z"]);
});
