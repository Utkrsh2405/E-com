/** Client-safe constants for the theme code editor (no node imports). */

export const FILES_PERMISSION = "files:edit" as const;

export const EDITABLE_EXTENSIONS = [".tsx", ".ts", ".css", ".json", ".md", ".svg", ".txt", ".html", ".js", ".mjs"] as const;

export const MAX_FILE_BYTES = 200 * 1024;
/** Cap for a JSON request body (content is JSON-escaped, so this is larger than MAX_FILE_BYTES). */
export const MAX_BODY_BYTES = 640 * 1024;
export const MAX_REL_PATH_LENGTH = 200;
export const MAX_VERSIONS_PER_FILE = 50;
export const HISTORY_DIR = ".file-editor-history";

export const WRITE_RATE_LIMIT = { limit: 60, windowSec: 600 } as const;

export type EditableRoot = {
  /** Relative to the project root, forward slashes. */
  path: string;
  kind: "dir" | "file";
  label: string;
  /** Sub-directories inside the root that are NOT editable. */
  excluded: readonly string[];
  /** Root may be created on first file creation (e.g. public/theme). */
  creatable: boolean;
};

export const EDITABLE_ROOTS: readonly EditableRoot[] = [
  { path: "src/components", kind: "dir", label: "Components", excluded: ["src/components/admin", "src/components/ui"], creatable: false },
  { path: "src/app/(shop)", kind: "dir", label: "Shop pages", excluded: [], creatable: false },
  { path: "src/app/(home)", kind: "dir", label: "Home pages", excluded: [], creatable: false },
  { path: "src/app/globals.css", kind: "file", label: "Global styles", excluded: [], creatable: false },
  { path: "public/theme", kind: "dir", label: "Theme assets", excluded: [], creatable: true },
];

export const FILE_EDITOR_WARNING =
  "Code saved here runs on your server. It can read environment secrets and your database. Only super admins can use this, it is meant for local development, and every change is backed up and audited.";

export type FileTreeNode = {
  name: string;
  /** Forward-slash path relative to the project root. */
  path: string;
  type: "file" | "dir";
  size?: number;
  /** Dirs only. Undefined when the listing was lazy and the dir has not been expanded. */
  children?: FileTreeNode[];
  /** Dirs only: true when lazy and there may be children to fetch. */
  hasChildren?: boolean;
};

export type VersionMeta = {
  id: string;
  path: string;
  time: string;
  bytes: number;
  sha256: string;
  userId: string | null;
  op: "write" | "delete" | "revert";
};

export type SyntaxIssue = { line: number; col: number; message: string };
