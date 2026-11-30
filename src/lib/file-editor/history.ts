import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { HISTORY_DIR, MAX_VERSIONS_PER_FILE, type VersionMeta } from "./constants";
import { FileEditorError } from "./errors";

const ID_RE = /^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z(-\d{1,3})?$/;

export const sha256 = (data: string | Buffer) => createHash("sha256").update(data).digest("hex");

const sha1 = (s: string) => createHash("sha1").update(s).digest("hex");

export function historyDirFor(projectRoot: string, rel: string) {
  // Lower-cased so case variants of the same file share one history on case-insensitive file systems.
  return path.join(path.resolve(projectRoot), HISTORY_DIR, sha1(rel.toLowerCase()));
}

export function isValidVersionId(id: unknown): id is string {
  return typeof id === "string" && ID_RE.test(id);
}

async function ids(dir: string): Promise<string[]> {
  try {
    const names = await readdir(dir);
    return names
      .filter((n) => n.endsWith(".bak"))
      .map((n) => n.slice(0, -4))
      .filter(isValidVersionId)
      .sort();
  } catch {
    return [];
  }
}

export type SnapshotInput = {
  root: string;
  rel: string;
  content: Buffer;
  userId: string | null;
  op: VersionMeta["op"];
};

/** Saves the previous content of a file BEFORE it is changed/deleted, then prunes to the newest 50. */
export async function snapshot(input: SnapshotInput): Promise<VersionMeta> {
  const dir = historyDirFor(input.root, input.rel);
  await mkdir(dir, { recursive: true });
  const base = new Date().toISOString().replace(/[:.]/g, "-");
  let id = base;
  for (let n = 1; ; n++) {
    try {
      await writeFile(path.join(dir, `${id}.bak`), input.content, { flag: "wx" });
      break;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "EEXIST" || n > 999) throw e;
      id = `${base}-${n}`;
    }
  }
  const meta: VersionMeta = {
    id,
    path: input.rel,
    time: new Date().toISOString(),
    bytes: input.content.length,
    sha256: sha256(input.content),
    userId: input.userId,
    op: input.op,
  };
  await writeFile(path.join(dir, `${id}.json`), JSON.stringify(meta), "utf8");
  await prune(dir);
  return meta;
}

export async function prune(dir: string, keep = MAX_VERSIONS_PER_FILE) {
  const all = await ids(dir);
  for (const id of all.slice(0, Math.max(0, all.length - keep))) {
    await unlink(path.join(dir, `${id}.bak`)).catch(() => {});
    await unlink(path.join(dir, `${id}.json`)).catch(() => {});
  }
}

/** Newest first. */
export async function listVersions(root: string, rel: string): Promise<VersionMeta[]> {
  const dir = historyDirFor(root, rel);
  const out: VersionMeta[] = [];
  for (const id of (await ids(dir)).reverse()) {
    try {
      const m = JSON.parse(await readFile(path.join(dir, `${id}.json`), "utf8")) as VersionMeta;
      out.push({ ...m, id, path: rel });
    } catch {
      // meta missing/corrupt: derive minimal info from the backup itself
      try {
        const buf = await readFile(path.join(dir, `${id}.bak`));
        out.push({ id, path: rel, time: id, bytes: buf.length, sha256: sha256(buf), userId: null, op: "write" });
      } catch {
        /* skip */
      }
    }
  }
  return out;
}

export async function readVersion(root: string, rel: string, id: unknown): Promise<{ meta: VersionMeta; content: Buffer }> {
  if (!isValidVersionId(id)) throw new FileEditorError("bad_version", "Invalid version id.");
  const dir = historyDirFor(root, rel);
  let content: Buffer;
  try {
    content = await readFile(path.join(dir, `${id}.bak`));
  } catch {
    throw new FileEditorError("not_found", "Version not found.");
  }
  const meta = (await listVersions(root, rel)).find((v) => v.id === id);
  return { meta: meta ?? { id, path: rel, time: id, bytes: content.length, sha256: sha256(content), userId: null, op: "write" }, content };
}
