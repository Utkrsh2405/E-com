import { z } from "zod";
import { revert } from "@/lib/file-editor/fs";
import { auditChange, errorResponse, guardRequest, ok, publicWrite, readJson } from "@/lib/file-editor/http";

const body = z.object({
  path: z.string().min(1).max(200),
  id: z.string().min(1).max(64),
  /** Current etag of the file on disk; may be "" only when the file is currently deleted. */
  etag: z.string().regex(/^([a-f0-9]{64})?$/),
});

export async function POST(req: Request) {
  const g = await guardRequest(req, { mutating: true });
  if (g instanceof Response) return g;
  try {
    const b = await readJson(req, body);
    const r = await revert(b.path, b.id, b.etag, { id: g.user.id });
    await auditChange(g.user, "files.revert", r, { restoredVersionId: b.id });
    return ok(publicWrite(r));
  } catch (e) {
    return errorResponse(e);
  }
}
