import { z } from "zod";
import { readVersion } from "@/lib/file-editor/fs";
import { errorResponse, guardRequest, ok } from "@/lib/file-editor/http";

const query = z.object({ path: z.string().min(1).max(200), id: z.string().min(1).max(64) });

export async function GET(req: Request) {
  const g = await guardRequest(req, { mutating: false });
  if (g instanceof Response) return g;
  try {
    const sp = new URL(req.url).searchParams;
    const q = query.parse({ path: sp.get("path"), id: sp.get("id") });
    const { meta, content } = await readVersion(q.path, q.id);
    return ok({ path: q.path, id: meta.id, time: meta.time, bytes: meta.bytes, sha256: meta.sha256, op: meta.op, content });
  } catch (e) {
    return errorResponse(e);
  }
}
