import { test } from "node:test";
import assert from "node:assert/strict";
import { addRevision, gateRestore, parseRevisions, shouldSnapshotSave, starterKindWarning, MAX_REVISIONS, SAVE_DEBOUNCE_MS, type StoredRevision } from "./revisions";

const rev = (n: number, kind: StoredRevision["kind"] = "save", blocks: unknown[] = []): StoredRevision => ({
  id: `r${n}`, at: new Date(1_700_000_000_000 + n * 1000).toISOString(), byUserId: null, byName: null, kind, label: "", blockCount: 0, blocks,
});
const code = (id: string, html: string) => ({ id, type: "CustomCode", props: { html, css: "", js: "" } });

test("cap drops oldest, newest first", () => {
  let list: StoredRevision[] = [];
  for (let i = 0; i < 25; i++) list = addRevision(list, rev(i));
  assert.equal(list.length, MAX_REVISIONS);
  assert.equal(list[0].id, "r24");
  assert.equal(list.at(-1)?.id, "r5");
});

test("oversize revision is skipped, not fatal", () => {
  const big = rev(1, "save", [{ x: "a".repeat(401 * 1024) }]);
  assert.deepEqual(addRevision([rev(0)], big).map((r) => r.id), ["r0"]);
});

test("parse sorts newest first and drops malformed", () => {
  const out = parseRevisions({ revisions: [rev(1), { id: 1 }, rev(3), rev(2)] });
  assert.deepEqual(out.map((r) => r.id), ["r3", "r2", "r1"]);
  assert.deepEqual(parseRevisions(null), []);
});

test("save debounce is 5 minutes", () => {
  const list = [rev(0, "save")];
  const t0 = Date.parse(list[0].at);
  assert.equal(shouldSnapshotSave(list, t0 + SAVE_DEBOUNCE_MS - 1), false);
  assert.equal(shouldSnapshotSave(list, t0 + SAVE_DEBOUNCE_MS), true);
  assert.equal(shouldSnapshotSave([rev(0, "publish")], t0), true);
});

test("restore gate: new code needs pages:code, existing code does not", () => {
  const stored = [code("a", "<b>1</b>")];
  assert.equal(gateRestore(["pages:write"], stored, [code("a", "<b>1</b>")]).ok, true);
  assert.equal(gateRestore(["pages:write"], stored, [code("a", "<b>2</b>")]).ok, false);
  assert.equal(gateRestore(["pages:write"], stored, [code("b", "x")]).ok, false);
  assert.equal(gateRestore(["pages:write", "pages:code"], stored, [code("b", "x")]).ok, true);
  assert.equal(gateRestore(["pages:write"], stored, [{ id: "t", type: "Heading", props: {} }]).ok, true);
});

test("starter kind rules warn on mismatch only", () => {
  assert.equal(starterKindWarning("HOME", "home"), null);
  assert.equal(starterKindWarning("CUSTOM_PAGE", "page"), null);
  assert.ok(starterKindWarning("HOME", "page"));
  assert.ok(starterKindWarning("CUSTOM_PAGE", "home"));
});
