import { lstat, realpath } from "node:fs/promises";
import path from "node:path";
import { EDITABLE_EXTENSIONS, EDITABLE_ROOTS, MAX_REL_PATH_LENGTH } from "./constants";
import { FileEditorError } from "./errors";

export type ResolvedPath = {
  /** Absolute path on disk. Server-only: never send to clients. */
  abs: string;
  /** Normalized forward-slash path relative to the project root. */
  rel: string;
  /** The allowlisted root (EDITABLE_ROOTS[].path) this path lives under. */
  root: string;
  /** Whether the target exists on disk. */
  exists: boolean;
};

export type ResolveOptions = {
  /** Project root; defaults to process.cwd(). Mainly for tests. */
  root?: string;
  /** "file" (default) requires an allowed extension; "dir" resolves an editable directory. */
  kind?: "file" | "dir";
};

const WIN_RESERVED = /^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³]|conin\$|conout\$|clock\$)$/i;
// 8.3 short names such as PROGRA~1 or FILE~1.TXT
const SHORT_NAME = /~[0-9]/;
const BAD_CHARS = /[\u0000-\u001f\u007f<>:"|?*\\]/;

// Invisible / format / private-use / unassigned code points and every space-like character except plain U+0020.
const WEIRD_CHARS = /[\p{C}\p{Zl}\p{Zp}]|[^\S ]|[   -   　]/u;

const bad = (msg: string) => new FileEditorError("bad_path", msg);
const denied = () => new FileEditorError("not_allowed", "That path is not editable.");

const lower = (s: string) => s.toLowerCase();

/** Validates one path segment (no separators). Throws bad_path. */
function checkSegment(seg: string) {
  if (seg === "" ) throw bad("Empty path segment.");
  if (seg === "." || seg === "..") throw bad("Relative path segments are not allowed.");
  if (BAD_CHARS.test(seg) || WEIRD_CHARS.test(seg)) throw bad("Path contains forbidden characters.");
  if (/[. ]$/.test(seg)) throw bad("Path segments may not end with a dot or space.");
  if (seg.startsWith(".")) throw denied();
  if (seg.startsWith(" ")) throw bad("Path segments may not start with a space.");
  const stem = seg.split(".")[0].trimEnd();
  if (WIN_RESERVED.test(stem)) throw bad("Reserved file name.");
  if (SHORT_NAME.test(seg)) throw bad("Short (8.3) names are not allowed.");
  if (seg.length > 100) throw bad("Path segment too long.");
}

/** Pure syntax validation + normalization of a client-supplied relative path. Throws FileEditorError. */
export function normalizeRelPath(input: unknown): string {
  if (typeof input !== "string" || input.length === 0) throw bad("Path is required.");
  if (input.length > MAX_REL_PATH_LENGTH) throw bad("Path is too long.");
  if (input.includes("\0")) throw bad("Path contains forbidden characters.");
  // Percent-encodings: never decode; reject anything that looks like an encoded byte (e.g. %2e%2e, %5c, %00).
  if (/%[0-9a-f]{2}/i.test(input)) throw bad("Encoded characters are not allowed in paths.");
  if (input.includes("\\")) throw bad("Use forward slashes in paths.");
  if (input.startsWith("/") || /^[a-zA-Z]:/.test(input) || path.isAbsolute(input) || path.win32.isAbsolute(input))
    throw bad("Absolute paths are not allowed.");
  if (input.endsWith("/")) throw bad("Path must not end with a slash.");
  // Unicode tricks: normalize and require stability (blocks fullwidth dots/slashes that fold to ASCII on some FS).
  if (input.normalize("NFKC") !== input) throw bad("Path contains non-canonical characters.");
  const segs = input.split("/");
  for (const s of segs) checkSegment(s);
  return segs.join("/");
}

const extOf = (rel: string) => path.posix.extname(rel).toLowerCase();
export const hasEditableExtension = (rel: string) => (EDITABLE_EXTENSIONS as readonly string[]).includes(extOf(rel));

const within = (rel: string, base: string) => rel === base || rel.startsWith(base + "/");

/**
 * Which allowlisted root covers this (already normalized) relative path, or null.
 * Case-insensitive on purpose: on case-insensitive file systems "SRC/Components/Admin" is the admin dir.
 */
export function matchRoot(rel: string, kind: "file" | "dir" = "file"): string | null {
  const l = lower(rel);
  for (const r of EDITABLE_ROOTS) {
    const rp = lower(r.path);
    if (r.kind === "file") {
      if (kind === "file" && l === rp) return r.path;
      continue;
    }
    if (kind === "file" ? !l.startsWith(rp + "/") : !within(l, rp)) continue;
    if (r.excluded.some((e) => within(l, lower(e)))) continue;
    return r.path;
  }
  return null;
}

async function lstatOrNull(p: string) {
  try {
    return await lstat(p);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT" || (e as NodeJS.ErrnoException).code === "ENOTDIR") return null;
    throw e;
  }
}

/**
 * The single gate for every file operation. Validates syntax, checks the allowlist, then verifies on disk that the
 * REAL location (symlinks/junctions resolved) is still inside an allowed root. Throws FileEditorError.
 */
export async function resolveEditablePath(input: unknown, opts: ResolveOptions = {}): Promise<ResolvedPath> {
  const kind = opts.kind ?? "file";
  const rel = normalizeRelPath(input);
  if (kind === "file") {
    if (!hasEditableExtension(rel)) throw new FileEditorError("not_allowed", "That file type is not editable.");
  }
  const root = matchRoot(rel, kind);
  if (!root) throw denied();
  // Roots are matched case-insensitively (to catch "SRC/Components/Admin"), but addressing or creating a path through
  // a differently-cased root is refused so a case-sensitive FS cannot grow stray "Public/Theme" trees.
  if (!rel.startsWith(root)) throw denied();

  const projectRoot = path.resolve(/*turbopackIgnore: true*/ opts.root ?? process.cwd());
  const abs = path.resolve(/*turbopackIgnore: true*/ projectRoot, ...rel.split("/"));
  // Belt and braces: the resolved path must still be under the project root, textually.
  const textual = path.relative(projectRoot, abs);
  if (!textual || textual.startsWith("..") || path.isAbsolute(textual)) throw denied();

  let realRoot: string;
  try {
    realRoot = await realpath(/*turbopackIgnore: true*/ projectRoot);
  } catch {
    throw new FileEditorError("internal", "Project root is unavailable.");
  }

  // Walk existing segments: none may be a symlink/junction. Remember where existence ends.
  const segs = rel.split("/");
  let cur = projectRoot;
  let existingDepth = 0;
  for (const s of segs) {
    cur = path.join(/*turbopackIgnore: true*/ cur, s);
    const st = await lstatOrNull(cur);
    if (!st) break;
    if (st.isSymbolicLink()) throw denied();
    existingDepth++;
  }
  const exists = existingDepth === segs.length;

  // Real path of the deepest existing ancestor + the not-yet-existing tail.
  const existingAbs = path.join(/*turbopackIgnore: true*/ projectRoot, ...segs.slice(0, existingDepth));
  let realExisting: string;
  try {
    realExisting = await realpath(existingAbs);
  } catch {
    throw denied();
  }
  const realTarget = path.join(realExisting, ...segs.slice(existingDepth));
  const realRel = path.relative(realRoot, realTarget);
  if (!realRel || realRel.startsWith("..") || path.isAbsolute(realRel)) throw denied();
  const realRelFwd = realRel.split(path.sep).join("/");
  if (matchRoot(realRelFwd, kind) === null) throw denied();
  // The real location must map back to the same relative path (ignoring case), otherwise something redirected it.
  if (lower(realRelFwd) !== lower(rel)) throw denied();

  if (exists) {
    const st = await lstatOrNull(abs);
    if (!st) throw new FileEditorError("not_found", "File not found.");
    if (kind === "file" && !st.isFile()) throw new FileEditorError("bad_path", "Not a regular file.");
    // A hard link may alias a file outside the allowlist (e.g. .env); realpath cannot detect that.
    if (kind === "file" && st.nlink > 1) throw denied();
    if (kind === "dir" && !st.isDirectory()) throw new FileEditorError("bad_path", "Not a directory.");
  } else {
    if (kind === "dir") throw new FileEditorError("not_found", "Directory not found.");
    // Creating a file: its allowlisted root must already exist unless the root is creatable (public/theme).
    const r = EDITABLE_ROOTS.find((x) => x.path === root);
    if (r && !r.creatable && existingDepth < r.path.split("/").length) throw denied();
  }
  return { abs: realTarget, rel, root, exists };
}
