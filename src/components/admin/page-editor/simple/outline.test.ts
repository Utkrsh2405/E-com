import assert from "node:assert/strict";
import { test } from "node:test";
import type { Block } from "@/components/blocks/tree";
import { addedIds, spotBetween, spotForAddButton, topLevelOf } from "./insert";
import { buildOutline, matchesQuery, niceName, outlineText } from "./outline";

const blk = (id: string, type: string, props: Record<string, unknown> = {}, children?: Block[]): Block => ({ id, type, props, ...(children ? { children } : {}) });

test("niceName never returns a raw type name", () => {
  assert.equal(niceName("CustomCode"), "Custom code");
  assert.equal(niceName("HeroBanner"), "Big banner");
  assert.equal(niceName("SomeNewThing"), "Some New Thing");
});

test("outlineText strips markup, clips and falls back to items", () => {
  assert.equal(outlineText(blk("a", "Heading", { heading: "  Hello   <b>world</b> " })), "Hello world");
  assert.equal(outlineText(blk("a", "Heading", { heading: "x".repeat(100) })).length, 64);
  assert.equal(outlineText(blk("a", "FAQ", { items: [{ question: "Shipping?" }] })), "Shipping?");
  assert.equal(outlineText(blk("a", "Spacer", { height: 20 })), "");
});

test("buildOutline counts nested blocks", () => {
  const rows = buildOutline([blk("a", "Section", {}, [blk("b", "Text", {}, []), blk("c", "Section", {}, [blk("d", "Text")])]), blk("e", "Divider")]);
  assert.deepEqual(rows.map((r) => r.nested), [3, 0]);
  assert.equal(rows[1].index, 1);
});

test("matchesQuery is word based and case insensitive", () => {
  assert.ok(matchesQuery("", "x"));
  assert.ok(matchesQuery("BIG ban", "Big banner", "x"));
  assert.ok(!matchesQuery("zzz", "Big banner"));
});

test("insert spots", () => {
  assert.deepEqual(spotBetween(-1, 3), { parentId: null, index: 0 });
  assert.deepEqual(spotBetween(1, 3), { parentId: null, index: 2 });
  assert.deepEqual(spotBetween(9, 3), { parentId: null, index: 3 });
  assert.deepEqual(spotForAddButton(["a", "b"], "a"), { parentId: null, index: 1 });
  assert.deepEqual(spotForAddButton(["a", "b"], null), { parentId: null, index: 2 });
  assert.deepEqual(spotForAddButton(["a", "b"], "zz"), { parentId: null, index: 2 });
});

test("topLevelOf and addedIds", () => {
  const t = [blk("a", "Section", {}, [blk("b", "Text")]), blk("c", "Divider")];
  assert.equal(topLevelOf(t, "b"), "a");
  assert.equal(topLevelOf(t, "c"), "c");
  assert.equal(topLevelOf(t, null), null);
  assert.deepEqual(addedIds(["a"], ["a", "n"]), ["n"]);
});
