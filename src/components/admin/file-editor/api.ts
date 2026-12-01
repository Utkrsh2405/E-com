import type { FileTreeNode, SyntaxIssue, VersionMeta } from "@/lib/file-editor/constants";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public data: Record<string, unknown> = {},
  ) {
    super(message);
  }
  get currentEtag(): string | undefined {
    return typeof this.data.currentEtag === "string" ? this.data.currentEtag : undefined;
  }
  get issues(): SyntaxIssue[] {
    return Array.isArray(this.data.errors) ? (this.data.errors as SyntaxIssue[]) : [];
  }
}

const BASE = "/api/admin/files";

async function call<T>(url: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method ?? "GET").toUpperCase();
  const headers: Record<string, string> = { Accept: "application/json" };
  // The server requires application/json on every mutating request (also DELETE with no body).
  if (method !== "GET") headers["Content-Type"] = "application/json";
  let res: Response;
  try {
    res = await fetch(url, { ...init, method, headers, cache: "no-store", credentials: "same-origin" });
  } catch {
    throw new ApiError(0, "network", "Network error. Is the dev server running?");
  }
  let data: Record<string, unknown> = {};
  try {
    data = (await res.json()) as Record<string, unknown>;
  } catch {
    /* non-JSON body */
  }
  if (!res.ok) {
    throw new ApiError(res.status, String(data.code ?? "error"), String(data.error ?? `Request failed (${res.status})`), data);
  }
  return data as T;
}

export type LoadedFile = { path: string; content: string; etag: string; size: number; mtime: string | number };
export type WriteResult = { path: string; etag: string; size: number; warnings: string[]; versionId: string | null };
export type VersionItem = Pick<VersionMeta, "id" | "time" | "bytes" | "sha256" | "userId" | "op">;

const q = (o: Record<string, string>) => new URLSearchParams(o).toString();

export const api = {
  tree: (dir?: string, lazy = true) =>
    call<{ tree: FileTreeNode[] }>(`${BASE}/tree?${q({ ...(lazy ? { lazy: "1" } : {}), ...(dir ? { dir } : {}) })}`),
  read: (path: string) => call<LoadedFile>(`${BASE}/content?${q({ path })}`),
  write: (path: string, content: string, etag: string) =>
    call<WriteResult>(`${BASE}/content`, { method: "PUT", body: JSON.stringify({ path, content, etag }) }),
  create: (path: string, content: string) => call<WriteResult>(`${BASE}/create`, { method: "POST", body: JSON.stringify({ path, content }) }),
  remove: (path: string, etag: string) =>
    call<{ path: string; deleted: boolean }>(`${BASE}/content?${q({ path, etag })}`, { method: "DELETE" }),
  versions: (path: string) => call<{ versions: VersionItem[] }>(`${BASE}/versions?${q({ path })}`),
  version: (path: string, id: string) => call<{ content: string; id: string; time: string; bytes: number }>(`${BASE}/version?${q({ path, id })}`),
  revert: (path: string, id: string, etag: string) =>
    call<WriteResult>(`${BASE}/revert`, { method: "POST", body: JSON.stringify({ path, id, etag }) }),
};
