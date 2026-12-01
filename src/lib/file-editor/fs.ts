import { randomBytes } from "node:crypto";
import { mkdir, open, readFile as fsReadFile, readdir, rename, stat, unlink, writeFile as fsWriteFile } from "node:fs/promises";
import path from "node:path";
import { EDITABLE_ROOTS, MAX_FILE_BYTES, type FileTreeNode, type VersionMeta } from "./constants";
import { FileEditorError } from "./errors";
import { listVersions as histList, readVersion as histRead, sha256, snapshot } from "./history";
import { hasEditableExtension, matchRoot, resolveEditablePath } from "./paths";
import { validateContent } from "./validate";

export type FsOpts = { root?: string };
const projectRoot = (o?: FsOpts) => path.resolve(/*turbopackIgnore: true*/ o?.root ?? process.cwd());

export type FileContent = { path: string; content: string; etag: string; size: number; mtime: string };
export type WriteResult = {
  path: string;
  etag: string;
  size: number;
  /** sha256/bytes before and after; for audit (never content). */
  before: { sha256: string | null; bytes: number };
  after: { sha256: string | null; bytes: number };
  version: VersionMeta | null;
  warnings: string[];
};

// In-process per-file lock so the etag check and the write are not interleaved.
const locks = new Map<string, Promise<unknown>>();
async function withLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const k = key.toLowerCase();
  const prev = locks.get(k) ?? Promise.resolve();
  const next = prev.catch(() => {}).then(fn);
  locks.set(k, next);
  try {
    return await next;
  } finally {
    if (locks.get(k) === next) locks.delete(k);
  }
}

function decodeText(buf: Buffer): string {
  if (buf.length > MAX_FILE_BYTES) throw new FileEditorError("too_large", "File is larger than 200 KB.");
  if (buf.includes(0)) throw new FileEditorError("not_text", "Binary files cannot be edited.");
  return buf.toString("utf8");
}

function checkIncoming(content: unknown): string {
  if (typeof content !== "string") throw new FileEditorError("not_text", "Content must be text.");
  if (Buffer.byteLength(content, "utf8") > MAX_FILE_BYTES) throw new FileEditorError("too_large", "File is larger than 200 KB.");
  if (content.includes("\0")) throw new FileEditorError("not_text", "Binary content is not allowed.");
  return content;
}

async function assertValid(rel: string, content: string): Promise<string[]> {
  const v = await validateContent(rel, content);
  if (!v.ok) {
    const first = v.errors[0];
    throw new FileEditorError("invalid_syntax", `Syntax error at line ${first.line}, column ${first.col}: ${first.message}`, {
      errors: v.errors,
    });
  }
  return v.warnings;
}

async function atomicWrite(abs: string, data: string) {
  const tmp = path.join(path.dirname(abs), `.${path.basename(abs)}.${randomBytes(6).toString("hex")}.tmp`);
  try {
    await fsWriteFile(tmp, data, { encoding: "utf8", flag: "wx" });
    await rename(tmp, abs);
  } catch (e) {
    await unlink(tmp).catch(() => {});
    throw e;
  }
}

async function readCurrent(abs: string): Promise<Buffer | null> {
  try {
    return await fsReadFile(abs);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw e;
  }
}

// ---------------------------------------------------------------- tree

const MAX_NODES = 5000;
const MAX_DEPTH = 14;
const SKIP_DIRS = new Set(["node_modules", ".next", ".git"]);

async function readDirNodes(absDir: string, relDir: string, lazy: boolean, depth: number, budget: { n: number }): Promise<FileTreeNode[]> {
  let entries;
  try {
    entries = await readdir(absDir, { withFileTypes: true });
  } catch {
    return [];
  }
  entries.sort((a, b) => Number(b.isDirectory()) - Number(a.isDirectory()) || a.name.localeCompare(b.name));
  const nodes: FileTreeNode[] = [];
  for (const e of entries) {
    if (budget.n <= 0) break;
    if (e.name.startsWith(".") || e.isSymbolicLink()) continue;
    const rel = `${relDir}/${e.name}`;
    if (e.isDirectory()) {
      if (SKIP_DIRS.has(e.name) || matchRoot(rel, "dir") === null) continue;
      budget.n--;
      const node: FileTreeNode = { name: e.name, path: rel, type: "dir" };
      if (lazy || depth >= MAX_DEPTH) node.hasChildren = true;
      else node.children = await readDirNodes(path.join(absDir, e.name), rel, false, depth + 1, budget);
      nodes.push(node);
    } else if (e.isFile()) {
      if (!hasEditableExtension(rel) || matchRoot(rel) === null) continue;
      let size = 0;
      try {
        size = (await stat(path.join(absDir, e.name))).size;
      } catch {
        continue;
      }
      budget.n--;
      nodes.push({ name: e.name, path: rel, type: "file", size });
    }
  }
  return nodes;
}

/**
 * Nested tree of allowed files/folders only. Without `dir`, returns one node per allowlisted root that exists
 * (public/theme is always shown so files can be created in it). With `lazy`, directories are returned without
 * children (hasChildren: true); pass `dir` to expand one directory (returns that directory's children).
 */
export async function listTree(opts: FsOpts & { lazy?: boolean; dir?: string } = {}): Promise<FileTreeNode[]> {
  const root = projectRoot(opts);
  const lazy = !!opts.lazy;
  const budget = { n: MAX_NODES };
  if (opts.dir) {
    const r = await resolveEditablePath(opts.dir, { root, kind: "dir" });
    return readDirNodes(r.abs, r.rel, lazy, 0, budget);
  }
  const out: FileTreeNode[] = [];
  for (const r of EDITABLE_ROOTS) {
    const name = r.path.split("/").pop()!;
    if (r.kind === "file") {
      try {
        const resolved = await resolveEditablePath(r.path, { root });
        const st = await stat(resolved.abs);
        out.push({ name, path: r.path, type: "file", size: st.size });
      } catch {
        /* missing or blocked */
      }
      continue;
    }
    let abs: string;
    let exists = true;
    try {
      abs = (await resolveEditablePath(r.path, { root, kind: "dir" })).abs;
    } catch (e) {
      if (e instanceof FileEditorError && e.code === "not_found") {
        exists = false;
        abs = "";
      } else continue;
    }
    const node: FileTreeNode = { name, path: r.path, type: "dir" };
    if (!exists) {
      if (r.creatable) node.children = [];
      else continue;
    } else if (lazy) node.hasChildren = true;
    else node.children = await readDirNodes(abs, r.path, false, 1, budget);
    out.push(node);
  }
  return out;
}

// ---------------------------------------------------------------- read / write

export async function readFile(rel: string, opts: FsOpts = {}): Promise<FileContent> {
  const r = await resolveEditablePath(rel, { root: projectRoot(opts) });
  if (!r.exists) throw new FileEditorError("not_found", "File not found.");
  const st = await stat(r.abs);
  if (st.size > MAX_FILE_BYTES) throw new FileEditorError("too_large", "File is larger than 200 KB.");
  const buf = await fsReadFile(r.abs);
  const content = decodeText(buf);
  return { path: r.rel, content, etag: sha256(buf), size: buf.length, mtime: st.mtime.toISOString() };
}

export async function writeFile(
  rel: string,
  content: unknown,
  etag: unknown,
  user: { id: string | null },
  opts: FsOpts = {},
): Promise<WriteResult> {
  const root = projectRoot(opts);
  const text = checkIncoming(content);
  const r = await resolveEditablePath(rel, { root });
  if (typeof etag !== "string" || !etag) throw new FileEditorError("conflict", "Missing etag.");
  const warnings = await assertValid(r.rel, text);
  return withLock(r.abs, async () => {
    // Re-resolve under the lock so a symlink/junction swapped in since the first check is caught.
    await resolveEditablePath(r.rel, { root });
    const current = await readCurrent(r.abs);
    if (!current) throw new FileEditorError("not_found", "File no longer exists. Use create instead.");
    const curHash = sha256(current);
    if (curHash !== etag) throw new FileEditorError("conflict", "The file changed on disk since you opened it.", { currentEtag: curHash });
    const version = await snapshot({ root, rel: r.rel, content: current, userId: user.id, op: "write" });
    await atomicWrite(r.abs, text);
    const buf = Buffer.from(text, "utf8");
    return {
      path: r.rel,
      etag: sha256(buf),
      size: buf.length,
      before: { sha256: curHash, bytes: current.length },
      after: { sha256: sha256(buf), bytes: buf.length },
      version,
      warnings,
    };
  });
}

export async function createFile(rel: string, content: unknown, opts: FsOpts = {}): Promise<WriteResult> {
  const root = projectRoot(opts);
  const text = checkIncoming(content ?? "");
  const r = await resolveEditablePath(rel, { root });
  const warnings = text === "" ? [] : await assertValid(r.rel, text);
  return withLock(r.abs, async () => {
    // Re-resolve under the lock: the parent chain may have changed.
    const again = await resolveEditablePath(r.rel, { root });
    if (again.exists) throw new FileEditorError("exists", "A file with that name already exists.");
    await mkdir(path.dirname(again.abs), { recursive: true });
    // Re-check after mkdir so a racing symlink swap cannot redirect the write.
    const final = await resolveEditablePath(r.rel, { root });
    let fh;
    try {
      fh = await open(final.abs, "wx");
      await fh.writeFile(text, "utf8");
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "EEXIST") throw new FileEditorError("exists", "A file with that name already exists.");
      throw e;
    } finally {
      await fh?.close();
    }
    const buf = Buffer.from(text, "utf8");
    return {
      path: r.rel,
      etag: sha256(buf),
      size: buf.length,
      before: { sha256: null, bytes: 0 },
      after: { sha256: sha256(buf), bytes: buf.length },
      version: null,
      warnings,
    };
  });
}

export async function deleteFile(rel: string, etag: unknown, user: { id: string | null }, opts: FsOpts = {}): Promise<WriteResult> {
  const root = projectRoot(opts);
  const r = await resolveEditablePath(rel, { root });
  if (typeof etag !== "string" || !etag) throw new FileEditorError("conflict", "Missing etag.");
  return withLock(r.abs, async () => {
    await resolveEditablePath(r.rel, { root });
    const current = await readCurrent(r.abs);
    if (!current) throw new FileEditorError("not_found", "File not found.");
    const curHash = sha256(current);
    if (curHash !== etag) throw new FileEditorError("conflict", "The file changed on disk since you opened it.", { currentEtag: curHash });
    const version = await snapshot({ root, rel: r.rel, content: current, userId: user.id, op: "delete" });
    await unlink(r.abs);
    return {
      path: r.rel,
      etag: "",
      size: 0,
      before: { sha256: curHash, bytes: current.length },
      after: { sha256: null, bytes: 0 },
      version,
      warnings: [],
    };
  });
}

// ---------------------------------------------------------------- versions

export async function listVersions(rel: string, opts: FsOpts = {}): Promise<VersionMeta[]> {
  const root = projectRoot(opts);
  const r = await resolveEditablePath(rel, { root });
  return histList(root, r.rel);
}

export async function readVersion(rel: string, id: unknown, opts: FsOpts = {}) {
  const root = projectRoot(opts);
  const r = await resolveEditablePath(rel, { root });
  const { meta, content } = await histRead(root, r.rel, id);
  return { meta, content: decodeText(content) };
}

/** Restores a previous version. Snapshots the current content first. If the file is currently deleted, etag may be empty. */
export async function revert(rel: string, id: unknown, etag: unknown, user: { id: string | null }, opts: FsOpts = {}): Promise<WriteResult> {
  const root = projectRoot(opts);
  const r = await resolveEditablePath(rel, { root });
  const { content } = await histRead(root, r.rel, id);
  const text = decodeText(content);
  const warnings = await assertValid(r.rel, text);
  return withLock(r.abs, async () => {
    const again = await resolveEditablePath(r.rel, { root });
    const current = await readCurrent(again.abs);
    if (current) {
      const curHash = sha256(current);
      if (typeof etag !== "string" || curHash !== etag)
        throw new FileEditorError("conflict", "The file changed on disk since you opened it.", { currentEtag: curHash });
    }
    const version = current ? await snapshot({ root, rel: r.rel, content: current, userId: user.id, op: "revert" }) : null;
    await mkdir(path.dirname(again.abs), { recursive: true });
    await resolveEditablePath(r.rel, { root });
    await atomicWrite(again.abs, text);
    const buf = Buffer.from(text, "utf8");
    return {
      path: r.rel,
      etag: sha256(buf),
      size: buf.length,
      before: { sha256: current ? sha256(current) : null, bytes: current?.length ?? 0 },
      after: { sha256: sha256(buf), bytes: buf.length },
      version,
      warnings,
    };
  });
}
