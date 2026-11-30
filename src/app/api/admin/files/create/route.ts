import { z } from "zod";
import { createFile } from "@/lib/file-editor/fs";
import { auditChange, errorResponse, guardRequest, ok, publicWrite, readJson } from "@/lib/file-editor/http";

const body = z.object({ path: z.string().min(1).max(200), content: z.string().optional() });

export async function POST(req: Request) {
  const g = await guardRequest(req, { mutating: true });
  if (g instanceof Response) return g;
  try {
    const b = await readJson(req, body);
    const r = await createFile(b.path, b.content ?? "");
    await auditChange(g.user, "files.create", r);
    return ok(publicWrite(r), 201);
  } catch (e) {
    return errorResponse(e);
  }
}
