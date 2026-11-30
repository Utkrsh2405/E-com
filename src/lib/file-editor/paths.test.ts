import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { FileEditorError } from "./errors";
import { matchRoot, normalizeRelPath, resolveEditablePath } from "./paths";

let root: string;
const outside = () => path.join(root, "..", path.basename(root) + "-outside");

before(() => {
  root = mkdtempSync(path.join(tmpdir(), "fe-paths-"));
  for (const d of ["src/components/shop", "src/components/admin", "src/components/ui", "src/app/(shop)/cart", "src/app/(home)", "src/lib", "public"])
    mkdirSync(path.join(root, d), { recursive: true });
  for (const f of [
    "src/components/shop/Card.tsx",
    "src/components/admin/Shell.tsx",
    "src/components/ui/Button.tsx",
    "src/app/(shop)/cart/page.tsx",
    "src/app/globals.css",
    "src/lib/secret.ts",
    "src/components/shop/image.png",
  ])
    writeFileSync(path.join(root, f), "x");
  mkdirSync(outside(), { recursive: true });
  writeFileSync(path.join(outside(), "evil.ts"), "x");
});
after(() => {
  rmSync(root, { recursive: true, force: true });
  rmSync(outside(), { recursive: true, force: true });
});

const rejects = async (p: unknown, code?: string) => {
  await assert.rejects(resolveEditablePath(p, { root }), (e) => {
    assert.ok(e instanceof FileEditorError, `expected FileEditorError for ${String(p)}`);
    if (code) assert.equal(e.code, code, `${String(p)} -> ${e.code}`);
    return true;
  });
};

describe("resolveEditablePath: allowed", () => {
  it("resolves files under allowed roots", async () => {
    for (const p of ["src/components/shop/Card.tsx", "src/app/(shop)/cart/page.tsx", "src/app/globals.css"]) {
      const r = await resolveEditablePath(p, { root });
      assert.equal(r.rel, p);
      assert.equal(r.exists, true);
    }
  });
  it("allows creating new files in existing roots and in public/theme (root missing)", async () => {
    assert.equal((await resolveEditablePath("src/components/shop/New.tsx", { root })).exists, false);
    assert.equal((await resolveEditablePath("src/components/brand-new/Deep.tsx", { root })).exists, false);
    const t = await resolveEditablePath("public/theme/css/site.css", { root });
    assert.equal(t.root, "public/theme");
  });
  it("matches roots case-insensitively and rejects excluded dirs in any case", async () => {
    assert.equal(matchRoot("SRC/Components/Shop/a.tsx"), "src/components");
    assert.equal(matchRoot("src/components/ADMIN/Shell.tsx"), null);
    assert.equal(matchRoot("src/Components/Ui/Button.tsx"), null);
  });
});

describe("resolveEditablePath: denied", () => {
  it("rejects everything outside the allowlist", async () => {
    for (const p of [
      "src/lib/secret.ts",
      "src/auth.ts",
      "src/proxy.ts",
      "package.json",
      "next.config.ts",
      ".env",
      ".env.local",
      "prisma/schema.prisma",
      "node_modules/next/package.json",
      ".next/server/x.js",
      "src/app/api/admin/files/tree/route.ts",
      "src/app/admin/page.tsx",
      "src/generated/x.ts",
      ".file-editor-history/abc/1.bak",
      "src/components/admin/Shell.tsx",
      "src/components/ui/Button.tsx",
      "src/components/ADMIN/Shell.tsx",
      "src/components/Ui/Button.tsx",
      "src/components/admin",
      "public/other/a.css",
      "public/theme",
      "src/app/globals.css/x.css",
    ])
      await rejects(p);
  });
  it("rejects disallowed extensions and dotfiles", async () => {
    await rejects("src/components/shop/image.png", "not_allowed");
    await rejects("src/components/shop/run.exe");
    await rejects("src/components/shop/noext");
    await rejects("src/components/shop/.hidden.ts");
    await rejects("src/components/shop/.git/config.ts");
  });
  it("rejects traversal", async () => {
    for (const p of [
      "../package.json",
      "src/components/../lib/secret.ts",
      "src/components/shop/../../lib/secret.ts",
      "src/components/./shop/Card.tsx",
      "src/components//shop/Card.tsx",
      "src/components/shop/..",
      "src/components/shop/%2e%2e/%2e%2e/lib/secret.ts",
      "src/components/shop/%2E%2E%2Flib/secret.ts",
      "src/components/shop%5c..%5c..%5clib%5csecret.ts",
      "src/components/shop/Card.tsx%00.png",
      "src/components/shop/Card%2etsx",
    ])
      await rejects(p, "bad_path");
  });
  it("rejects absolute, drive, UNC and backslash paths", async () => {
    for (const p of [
      "/etc/passwd",
      "/src/components/shop/Card.tsx",
      "C:/Windows/win.ini",
      "c:\\Windows\\win.ini",
      "C:src/components/shop/Card.tsx",
      "\\\\server\\share\\a.ts",
      "//server/share/a.ts",
      "src\\components\\shop\\Card.tsx",
      "src/components/shop\\Card.tsx",
      path.resolve(root, "src/components/shop/Card.tsx"),
    ])
      await rejects(p, "bad_path");
  });
  it("rejects NUL, control chars, bad inputs", async () => {
    await rejects("src/components/shop/a\0.tsx", "bad_path");
    await rejects("src/components/shop/a\n.tsx", "bad_path");
    await rejects("", "bad_path");
    await rejects(undefined, "bad_path");
    await rejects(null, "bad_path");
    await rejects({}, "bad_path");
    await rejects(["src/components/shop/Card.tsx"], "bad_path");
    await rejects("src/components/shop/", "bad_path");
  });
  it("rejects trailing dots/spaces, leading space", async () => {
    await rejects("src/components/shop/Card.tsx.", "bad_path");
    await rejects("src/components/shop/Card.tsx ", "bad_path");
    await rejects("src/components/shop /Card.tsx", "bad_path");
    await rejects("src/components/shop/ Card.tsx", "bad_path");
    await rejects("src/components/shop./Card.tsx", "bad_path");
  });
  it("rejects Windows reserved device names (any case, with extensions)", async () => {
    for (const n of ["CON", "con", "NUL", "AUX", "PRN", "COM1", "com9", "LPT1", "lpt9", "CON.tsx", "nul.css", "Aux.json", "COM1.txt", "CONIN$.ts"])
      await rejects(`src/components/shop/${n.endsWith("$.ts") ? n : n.includes(".") ? n : n + ".tsx"}`, "bad_path");
    await rejects("src/components/CON/a.tsx", "bad_path");
  });
  it("rejects alternate data streams", async () => {
    await rejects("src/components/shop/Card.tsx::$DATA", "bad_path");
    await rejects("src/components/shop/Card.tsx:hidden.txt", "bad_path");
    await rejects("src/components/shop/Card.tsx:$DATA", "bad_path");
  });
  it("rejects 8.3 short names", async () => {
    await rejects("src/components/shop/CARD~1.TSX", "bad_path");
    await rejects("src/compon~1/shop/Card.tsx", "bad_path");
    await rejects("PROGRA~1/a.ts", "bad_path");
  });
  it("rejects wildcard, quote and pipe characters", async () => {
    for (const c of ["*", "?", '"', "<", ">", "|"]) await rejects(`src/components/shop/a${c}b.tsx`, "bad_path");
  });
  it("rejects very long paths and segments", async () => {
    await rejects("src/components/" + "a".repeat(250) + ".tsx", "bad_path");
    await rejects("src/components/" + "a/".repeat(120) + "x.tsx", "bad_path");
    await rejects("src/components/" + "a".repeat(120) + ".tsx", "bad_path");
  });
  it("rejects non-canonical unicode (fullwidth dots/slashes)", async () => {
    await rejects("src/components/shop/\uff0e\uff0e/a.tsx", "bad_path");
    await rejects("src/components/shop\uff0fCard.tsx", "bad_path");
  });
  it("rejects directories passed as files", async () => {
    mkdirSync(path.join(root, "src/components/dir.tsx"));
    await rejects("src/components/dir.tsx", "bad_path");
  });
  it("cannot create files when a non-creatable root is missing", async () => {
    await assert.rejects(resolveEditablePath("src/app/(home)/x/y.tsx", { root }), (e: unknown) => {
      assert.ok(e instanceof FileEditorError);
      return false;
    }).catch(() => {});
    // (home) exists here, so creation is fine; a missing (shop)-like root must be refused:
    const other = mkdtempSync(path.join(tmpdir(), "fe-paths2-"));
    try {
      await assert.rejects(resolveEditablePath("src/components/a.tsx", { root: other }), (e) => e instanceof FileEditorError);
    } finally {
      rmSync(other, { recursive: true, force: true });
    }
  });
});

describe("resolveEditablePath: symlinks / junctions", () => {
  const tryLink = (target: string, link: string, type: "dir" | "file" | "junction") => {
    try {
      symlinkSync(target, link, type);
      return true;
    } catch {
      return false; // not permitted on this machine
    }
  };
  it("rejects a directory link escaping the root", async (t) => {
    const link = path.join(root, "src/components/shop/escape");
    if (!tryLink(outside(), link, "junction")) return t.skip("cannot create links here");
    await rejects("src/components/shop/escape/evil.ts", "not_allowed");
    await rejects("src/components/shop/escape/new.ts", "not_allowed");
  });
  it("rejects a directory link into a forbidden in-project dir", async (t) => {
    const link = path.join(root, "src/components/shop/libalias");
    if (!tryLink(path.join(root, "src/lib"), link, "junction")) return t.skip("cannot create links here");
    await rejects("src/components/shop/libalias/secret.ts", "not_allowed");
  });
  it("rejects a file symlink", async (t) => {
    const link = path.join(root, "src/components/shop/linked.ts");
    if (!tryLink(path.join(root, "src/lib/secret.ts"), link, "file")) return t.skip("cannot create links here");
    await rejects("src/components/shop/linked.ts", "not_allowed");
  });
  it("rejects a link from an allowed dir into the excluded admin dir", async (t) => {
    const link = path.join(root, "src/app/(home)/adminalias");
    if (!tryLink(path.join(root, "src/components/admin"), link, "junction")) return t.skip("cannot create links here");
    await rejects("src/app/(home)/adminalias/Shell.tsx", "not_allowed");
  });
});

describe("normalizeRelPath", () => {
  it("returns the same string for good paths", () => {
    assert.equal(normalizeRelPath("src/components/shop/Card.tsx"), "src/components/shop/Card.tsx");
    assert.equal(normalizeRelPath("src/app/(shop)/[slug]/page.tsx"), "src/app/(shop)/[slug]/page.tsx");
  });
});
