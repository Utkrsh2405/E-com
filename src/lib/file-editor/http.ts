import { NextResponse } from "next/server";
import { ZodError, type ZodType } from "zod";
import { ForbiddenError, audit, requirePermission } from "@/lib/guard";
import { limitBy } from "@/lib/rate-limit";
import { FILES_PERMISSION, MAX_BODY_BYTES, WRITE_RATE_LIMIT } from "./constants";
import { getFileEditorStatus } from "./config";
import { FileEditorError } from "./errors";
import type { WriteResult } from "./fs";

export type EditorUser = Awaited<ReturnType<typeof requirePermission>>;

const json = (body: Record<string, unknown>, status: number) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** Same-origin check for mutating requests: Origin must match Host (blocks cross-site requests). */
export function isSameOrigin(req: Request): boolean {
  const fetchSite = req.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin") return false;
  const origin = req.headers.get("origin");
  if (!origin) return false;
  let host: string;
  try {
    host = new URL(origin).host.toLowerCase();
  } catch {
    return false;
  }
  const allowed = [req.headers.get("host"), req.headers.get("x-forwarded-host")]
    .filter((h): h is string => !!h)
    .map((h) => h.split(",")[0].trim().toLowerCase());
  return allowed.includes(host);
}

/**
 * Runs the shared checks in the required order: feature gate (404), session + files:edit (401/403), and for
 * mutating requests same-origin (403), JSON content type (415) and the per-user rate limit (429).
 * Returns the user, or a Response to return immediately.
 */
export async function guardRequest(req: Request, opts: { mutating: boolean }): Promise<{ user: EditorUser } | Response> {
  if (!getFileEditorStatus().enabled) return json({ error: "Not found", code: "disabled" }, 404);
  let user: EditorUser;
  try {
    user = await requirePermission(FILES_PERMISSION);
  } catch (e) {
    if (e instanceof ForbiddenError) {
      const unauth = e.message === "Not authenticated";
      return json({ error: unauth ? "Not authenticated" : "Forbidden" }, unauth ? 401 : 403);
    }
    console.error("[file-editor] auth failure", e);
    return json({ error: "Something went wrong." }, 500);
  }
  if (opts.mutating) {
    if (!isSameOrigin(req)) return json({ error: "Cross-origin requests are not allowed." }, 403);
    const ct = (req.headers.get("content-type") ?? "").toLowerCase();
    if (!ct.startsWith("application/json")) return json({ error: "Content-Type must be application/json." }, 415);
    if (!(await limitBy("file-editor:write", user.id, WRITE_RATE_LIMIT.limit, WRITE_RATE_LIMIT.windowSec)))
      return json({ error: "Too many changes. Try again in a few minutes." }, 429);
  }
  return { user };
}

/** Reads and parses a JSON body with a hard byte cap (works with chunked bodies too). */
export async function readJson<T>(req: Request, schema: ZodType<T>): Promise<T> {
  const declared = Number(req.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) throw new FileEditorError("too_large", "Request body is too large.");
  let text = "";
  if (req.body) {
    const reader = req.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BODY_BYTES) {
        await reader.cancel().catch(() => {});
        throw new FileEditorError("too_large", "Request body is too large.");
      }
      chunks.push(value);
    }
    text = Buffer.concat(chunks).toString("utf8");
  }
  let raw: unknown;
  try {
    raw = text ? JSON.parse(text) : {};
  } catch {
    throw new FileEditorError("bad_path", "Request body is not valid JSON.");
  }
  return schema.parse(raw);
}

/** Maps any thrown error to a safe JSON response (no absolute paths, no stack traces). */
export function errorResponse(e: unknown): Response {
  if (e instanceof FileEditorError) {
    const extra = e.extra ?? {};
    return json({ error: e.message, code: e.code, ...extra }, e.status);
  }
  if (e instanceof ZodError) return json({ error: "Invalid request.", code: "invalid_request" }, 400);
  console.error("[file-editor] unexpected error", e);
  return json({ error: "Something went wrong.", code: "internal" }, 500);
}

export const ok = (body: Record<string, unknown>, status = 200) => json(body, status);

/** Audit a mutation. Records path + byte counts + sha256 digests only, never content. Never throws. */
export async function auditChange(
  user: EditorUser,
  action: "files.create" | "files.write" | "files.delete" | "files.revert",
  r: WriteResult,
  extra?: Record<string, unknown>,
) {
  try {
    await audit(
      user.id,
      action,
      { type: "SourceFile", id: r.path },
      {
        path: r.path,
        bytesBefore: r.before.bytes,
        bytesAfter: r.after.bytes,
        sha256Before: r.before.sha256,
        sha256After: r.after.sha256,
        versionId: r.version?.id ?? null,
        ...extra,
      },
    );
  } catch (e) {
    console.error("[file-editor] audit write failed", e);
  }
}

export const publicWrite = (r: WriteResult) => ({
  path: r.path,
  etag: r.etag,
  size: r.size,
  warnings: r.warnings,
  versionId: r.version?.id ?? null,
});
