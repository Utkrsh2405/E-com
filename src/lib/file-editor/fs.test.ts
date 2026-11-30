import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { MAX_FILE_BYTES, MAX_VERSIONS_PER_FILE } from "./constants";
import { FileEditorError } from "./errors";
import { createFile, deleteFile, listTree, listVersions, readFile, readVersion, revert, writeFile } from "./fs";
import { historyDirFor, sha256 } from "./history";

let root: string;
const o = () => ({ root });
const u = { id: "user1" };
const P = "src/components/shop/Card.tsx";
const code = (code: string, fn: () => Promise<unknown>) =>
  assert.rejects(fn(), (e) => {
    assert.ok(e instanceof FileEditorError, String(e));
    assert.equal(e.code, code);
    return true;
  });

before(() => {
  root = mkdtempSync(path.join(tmpdir(), "fe-fs-"));
  for (const d of ["src/components/shop", "src/components/admin", "src/app/(shop)", "src/app/(home)", "src/lib", "public"]) mkdirSync(path.join(root, d), { recursive: true });
  writeFileSync(path.join(root, P), "export const a = 1;\n");
  writeFileSync(path.join(root, "src/components/admin/Shell.tsx"), "x");
  writeFileSync(path.join(root, "src/lib/secret.ts"), "x");
  writeFileSync(path.join(root, "src/app/globals.css"), "a{}");
  writeFileSync(path.join(root, "src/components/shop/bin.ts"), Buffer.from([65, 0, 66]));
});
after(() => rmSync(root, { recursive: true, force: true }));

describe("tree", () => {
  it("lists only allowed files and folders", async () => {
    const tree = await listTree(o());
    const flat: string[] = [];
    const walk = (n: typeof tree) => n.forEach((x) => (flat.push(x.path), x.children && walk(x.children)));
    walk(tree);
    assert.ok(flat.includes(P));
    assert.ok(flat.includes("src/app/globals.css"));
    assert.ok(flat.includes("public/theme"));
    assert.ok(!flat.some((p) => p.includes("admin") || p.includes("src/lib") || p.includes(".file-editor")));
    const card = tree.flatMap((n) => n.children ?? []).flatMap((n) => n.children ?? []).find((n) => n.path === P);
    assert.ok(card && typeof card.size === "number");
  });
  it("lazy mode returns dirs without children and can expand one dir", async () => {
    const top = await listTree({ ...o(), lazy: true });
    const comp = top.find((n) => n.path === "src/components")!;
    assert.equal(comp.children, undefined);
    assert.equal(comp.hasChildren, true);
    const kids = await listTree({ ...o(), dir: "src/components", lazy: true });
    assert.deepEqual(kids.map((k) => k.name), ["shop"]);
    await code("not_allowed", () => listTree({ ...o(), dir: "src/lib" }));
    await code("not_allowed", () => listTree({ ...o(), dir: "src/components/admin" }));
  });
});

describe("read/write", () => {
  it("reads with etag, rejects binary and forbidden", async () => {
    const f = await readFile(P, o());
    assert.equal(f.etag, sha256(f.content));
    await code("not_text", () => readFile("src/components/shop/bin.ts", o()));
    await code("not_allowed", () => readFile("src/lib/secret.ts", o()));
    await code("not_found", () => readFile("src/components/shop/missing.tsx", o()));
  });
  it("writes atomically, snapshots previous content, enforces etag", async () => {
    const f = await readFile(P, o());
    const r = await writeFile(P, "export const a = 2;\n", f.etag, u, o());
    assert.equal(readFileSync(path.join(root, P), "utf8"), "export const a = 2;\n");
    assert.equal(r.before.sha256, f.etag);
    assert.equal(r.after.sha256, sha256("export const a = 2;\n"));
    const vs = await listVersions(P, o());
    assert.equal(vs.length, 1);
    assert.equal(vs[0].userId, "user1");
    assert.equal((await readVersion(P, vs[0].id, o())).content, "export const a = 1;\n");
    assert.ok(!readdirSync(path.join(root, "src/components/shop")).some((n) => n.endsWith(".tmp")));
    // stale etag -> conflict, file unchanged
    await code("conflict", () => writeFile(P, "export const a = 3;\n", f.etag, u, o()));
    assert.equal(readFileSync(path.join(root, P), "utf8"), "export const a = 2;\n");
    await code("conflict", () => writeFile(P, "export const a = 3;\n", "", u, o()));
  });
  it("refuses syntax errors, oversize, NUL and bad targets", async () => {
    const f = await readFile(P, o());
    await assert.rejects(writeFile(P, "export const = ;", f.etag, u, o()), (e) => {
      assert.ok(e instanceof FileEditorError);
      assert.equal(e.code, "invalid_syntax");
      assert.ok(Array.isArray(e.extra?.errors));
      return true;
    });
    await code("too_large", () => writeFile(P, "a".repeat(MAX_FILE_BYTES + 1), f.etag, u, o()));
    await code("not_text", () => writeFile(P, "a\0b", f.etag, u, o()));
    await code("not_allowed", () => writeFile("src/lib/secret.ts", "x", f.etag, u, o()));
    assert.equal((await readFile(P, o())).etag, f.etag);
  });
  it("serializes concurrent writes with the same etag (exactly one wins)", async () => {
    const f = await readFile("src/app/globals.css", o());
    const res = await Promise.allSettled([
      writeFile("src/app/globals.css", "b{}", f.etag, u, o()),
      writeFile("src/app/globals.css", "c{}", f.etag, u, o()),
    ]);
    assert.equal(res.filter((r) => r.status === "fulfilled").length, 1);
  });
});

describe("create/delete/revert", () => {
  it("creates new files (including new dirs), fails if exists, validates", async () => {
    const r = await createFile("src/components/shop/New.tsx", "export const n = 1;\n", o());
    assert.equal(r.before.sha256, null);
    await code("exists", () => createFile("src/components/shop/New.tsx", "", o()));
    await createFile("public/theme/css/site.css", "a{color:red}", o());
    assert.ok(existsSync(path.join(root, "public/theme/css/site.css")));
    await createFile("src/components/shop/Empty.tsx", "", o());
    await code("invalid_syntax", () => createFile("src/components/shop/Bad.tsx", "const = ;", o()));
    await code("not_allowed", () => createFile("src/lib/x.ts", "", o()));
    await code("not_allowed", () => createFile("src/components/admin/x.tsx", "", o()));
    await code("not_allowed", () => createFile("src/components/shop/x.png", "", o()));
  });
  it("deletes to history and can revert a deleted file", async () => {
    const f = await readFile("src/components/shop/New.tsx", o());
    await code("conflict", () => deleteFile("src/components/shop/New.tsx", "0".repeat(64), u, o()));
    const d = await deleteFile("src/components/shop/New.tsx", f.etag, u, o());
    assert.equal(d.after.sha256, null);
    assert.ok(!existsSync(path.join(root, "src/components/shop/New.tsx")));
    const vs = await listVersions("src/components/shop/New.tsx", o());
    assert.equal(vs[0].op, "delete");
    const r = await revert("src/components/shop/New.tsx", vs[0].id, "", u, o());
    assert.equal(r.version, null);
    assert.equal(readFileSync(path.join(root, "src/components/shop/New.tsx"), "utf8"), "export const n = 1;\n");
  });
  it("revert snapshots current content first and enforces etag", async () => {
    const vs0 = await listVersions(P, o());
    const cur = await readFile(P, o());
    await code("conflict", () => revert(P, vs0[0].id, "0".repeat(64), u, o()));
    const r = await revert(P, vs0[0].id, cur.etag, u, o());
    assert.equal(readFileSync(path.join(root, P), "utf8"), "export const a = 1;\n");
    const vs1 = await listVersions(P, o());
    assert.equal(vs1.length, vs0.length + 1);
    assert.equal(vs1[0].op, "revert");
    assert.equal(vs1[0].sha256, cur.etag);
    assert.equal(r.before.sha256, cur.etag);
    await code("bad_version", () => revert(P, "../../x", r.etag, u, o()));
    await code("bad_version", () => readVersion(P, "..\\..\\x", o()));
    await code("not_found", () => readVersion(P, "2020-01-01T00-00-00-000Z", o()));
  });
  it("keeps only the newest 50 versions", async () => {
    const f = "src/components/shop/Many.ts";
    await createFile(f, "export const v = 0;\n", o());
    let etag = (await readFile(f, o())).etag;
    for (let i = 1; i <= MAX_VERSIONS_PER_FILE + 5; i++) etag = (await writeFile(f, `export const v = ${i};\n`, etag, u, o())).etag;
    const vs = await listVersions(f, o());
    assert.equal(vs.length, MAX_VERSIONS_PER_FILE);
    // newest first; oldest 5 pruned so v=0..4 are gone
    const oldest = await readVersion(f, vs[vs.length - 1].id, o());
    assert.equal(oldest.content, "export const v = 5;\n");
    assert.equal(readdirSync(historyDirFor(root, f)).filter((n) => n.endsWith(".bak")).length, MAX_VERSIONS_PER_FILE);
  });
});
