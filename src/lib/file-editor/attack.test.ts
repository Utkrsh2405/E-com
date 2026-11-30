import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { FileEditorError } from "./errors";
import { createFile, readFile, writeFile } from "./fs";
import { resolveEditablePath } from "./paths";

let root: string;
let outside: string;
const o = () => ({ root });
const denied = (fn: () => Promise<unknown>) =>
  assert.rejects(fn(), (e) => {
    assert.ok(e instanceof FileEditorError, String(e));
    assert.ok(["not_allowed", "bad_path"].includes(e.code), e.code);
    return true;
  });

before(() => {
  root = mkdtempSync(path.join(tmpdir(), "fe-atk-"));
  outside = mkdtempSync(path.join(tmpdir(), "fe-out-"));
  for (const d of ["src/components/shop", "src/components/admin", "src/app/(shop)", "src/lib", "public/theme"]) mkdirSync(path.join(root, d), { recursive: true });
  writeFileSync(path.join(root, ".env"), "SECRET=1");
  writeFileSync(path.join(root, "src/lib/secret.ts"), "export const s=1");
  writeFileSync(path.join(root, "src/components/admin/Shell.tsx"), "x");
  writeFileSync(path.join(outside, "loot.ts"), "export const loot=1");
});
after(() => {
  rmSync(root, { recursive: true, force: true });
  rmSync(outside, { recursive: true, force: true });
});

describe("adversarial paths", () => {
  const bad = [
    "src/components/../lib/secret.ts", "src/components/shop/../../lib/secret.ts", "....//....//.env", "src/components/....//x.tsx",
    "src%2Flib%2Fsecret.ts", "src/components/%2e%2e/lib/secret.ts", String.raw`src/components\..\lib\secret.ts`, "C:/Windows/win.ini", "c:secret.ts",
    "//server/share/x.ts", String.raw`\\server\share\x.ts`, "/etc/passwd", "src/components/shop/a.tsx::$DATA", "src/components/shop/a.tsx:stream",
    "src/components/shop/CON.tsx", "src/components/shop/nul.ts", "src/components/shop/a.tsx.", "src/components/shop/a.tsx ", "src/components/SHOP~1/a.tsx",
    "src/components/shop/\u2025/x.tsx", "src/components/shop/\uFF0E\uFF0E/x.tsx", "src/components/shop/a\u0000.tsx", ".env", ".file-editor-history/x/y.bak",
    "src/components/shop/.hidden.tsx", "src/lib/secret.ts", "src/auth.ts", "package.json", "next.config.ts", "prisma/schema.prisma",
    "src/components/admin/Shell.tsx", "SRC/Components/ADMIN/Shell.tsx", "src/components/Ui/Button.tsx", "src/components/admin./x.tsx",
    "src/components/shop/x.exe", "src/components/shop/x", "src/app/api/x.ts", "src/app/admin/x.tsx", "src/app/globals.css/x.css",
    "public/theme/../../.env", "public/themeX/a.js", "src/app/(shop)x/a.tsx", "src/components/shop/COM1.txt", "src/components/shop/lpt1.tsx",
    "src/components/shop/a.tsx\u202e", "src/components/shop/x\u200b.tsx",
  ];
  for (const p of bad)
    it(`rejects ${JSON.stringify(p)}`, async () => {
      await denied(() => resolveEditablePath(p, o()));
    });
  it("rejects non-strings", async () => {
    for (const v of [null, undefined, 1, {}, ["src/components/a.tsx"]]) await denied(() => resolveEditablePath(v, o()));
  });
  it("rejects wrong-case root on create (no stray dirs)", async () => {
    await denied(() => createFile("Public/Theme/x.js", "1", o()));
    await denied(() => createFile("SRC/components/shop/x.tsx", "1", o()));
  });
});

describe("junction escapes", () => {
  it("junction inside allowed root -> outside dir", async (t) => {
    try {
      execFileSync("cmd.exe", ["/c", "mklink", "/J", path.join(root, "src/components/evil"), outside], { stdio: "ignore" });
    } catch {
      return t.skip("cannot create junction");
    }
    assert.ok(existsSync(path.join(root, "src/components/evil/loot.ts")));
    await denied(() => readFile("src/components/evil/loot.ts", o()));
    await denied(() => writeFile("src/components/evil/loot.ts", "pwn", "a".repeat(64), { id: "u" }, o()));
    await denied(() => createFile("src/components/evil/new.ts", "pwn", o()));
    assert.equal(readFileSync(path.join(outside, "loot.ts"), "utf8"), "export const loot=1");
    assert.ok(!existsSync(path.join(outside, "new.ts")));
  });
  it("junction inside allowed root -> forbidden sibling (admin / lib)", async (t) => {
    try {
      execFileSync("cmd.exe", ["/c", "mklink", "/J", path.join(root, "src/components/shop/adm"), path.join(root, "src/components/admin")], { stdio: "ignore" });
      execFileSync("cmd.exe", ["/c", "mklink", "/J", path.join(root, "public/theme/lib"), path.join(root, "src/lib")], { stdio: "ignore" });
    } catch {
      return t.skip("cannot create junction");
    }
    await denied(() => readFile("src/components/shop/adm/Shell.tsx", o()));
    await denied(() => readFile("public/theme/lib/secret.ts", o()));
    await denied(() => createFile("public/theme/lib/new.ts", "x", o()));
  });
  it("junction AT the root (public/theme)", async (t) => {
    rmSync(path.join(root, "public/theme"), { recursive: true, force: true });
    try {
      execFileSync("cmd.exe", ["/c", "mklink", "/J", path.join(root, "public/theme"), outside], { stdio: "ignore" });
    } catch {
      return t.skip("cannot create junction");
    }
    await denied(() => createFile("public/theme/new.js", "x", o()));
    await denied(() => readFile("public/theme/loot.ts", o()));
  });
  it("hard link to a forbidden file", async (t) => {
    try {
      linkSync(path.join(root, ".env"), path.join(root, "src/components/shop/env.txt"));
    } catch {
      return t.skip("cannot hardlink");
    }
    await denied(() => readFile("src/components/shop/env.txt", o()));
  });
});

describe("history and concurrency", () => {
  const A = "src/components/shop/A.tsx";
  const B = "src/components/shop/B.tsx";
  const u = { id: "u" };
  it("version ids cannot traverse; versions are per path; revert cannot use another file's snapshot", async () => {
    const { listVersions, readVersion, revert } = await import("./fs");
    const { sha256 } = await import("./history");
    await createFile(A, "export const a = 1;\n", o());
    await createFile(B, "export const b = 1;\n", o());
    const a0 = await readFile(A, o());
    const wa = await writeFile(A, "export const a = 2;\n", a0.etag, u, o());
    const id = wa.version!.id;
    for (const bad of ["../../.env", String.raw`..\x`,`${id}/../${id}`, `${id}.bak`, "", "x".repeat(70), `${id}\0`]) {
      await assert.rejects(readVersion(A, bad, o()), (e) => e instanceof FileEditorError && e.code === "bad_version");
    }
    assert.equal((await listVersions(B, o())).length, 0);
    await assert.rejects(readVersion(B, id, o()), (e) => e instanceof FileEditorError && e.code === "not_found");
    const b0 = await readFile(B, o());
    await assert.rejects(revert(B, id, b0.etag, u, o()), (e) => e instanceof FileEditorError && e.code === "not_found");
    assert.equal(b0.content, "export const b = 1;\n");
    void sha256;
  });
  it("concurrent writes with the same etag: exactly one wins", async () => {
    const cur = await readFile(A, o());
    const rs = await Promise.allSettled([1, 2, 3, 4].map((n) => writeFile(A, `export const a = ${10 + n};\n`, cur.etag, u, o())));
    assert.equal(rs.filter((r) => r.status === "fulfilled").length, 1);
  });
  it("BOM, CRLF and NUL handling", async () => {
    const cur = await readFile(A, o());
    await writeFile(A, "\uFEFFexport const a = 1;\r\nexport const b = 2;\r\n", cur.etag, u, o());
    const again = await readFile(A, o());
    await assert.rejects(writeFile(A, "export const a = 1;\0", again.etag, u, o()), (e) => e instanceof FileEditorError && e.code === "not_text");
    await assert.rejects(writeFile(A, "export const = ;", again.etag, u, o()), (e) => e instanceof FileEditorError && e.code === "invalid_syntax");
    await assert.rejects(writeFile(A, "x".repeat(200 * 1024 + 1), again.etag, u, o()), (e) => e instanceof FileEditorError && e.code === "too_large");
    assert.equal((await readFile(A, o())).etag, again.etag);
  });
  it("oversized on-disk file is refused before it is read into memory", async () => {
    writeFileSync(path.join(root, "src/components/shop/Big.ts"), "a".repeat(300 * 1024));
    await assert.rejects(readFile("src/components/shop/Big.ts", o()), (e) => e instanceof FileEditorError && e.code === "too_large");
  });
});
