import { z } from "zod";
import { deleteFile, readFile, writeFile } from "@/lib/file-editor/fs";
import { auditChange, errorResponse, guardRequest, ok, publicWrite, readJson } from "@/lib/file-editor/http";

const etagSchema = z.string().regex(/^[a-f0-9]{64}$/, "bad etag");
const pathSchema = z.string().min(1).max(200);
const putBody = z.object({ path: pathSchema, content: z.string(), etag: etagSchema });

export async function GET(req: Request) {
  const g = await guardRequest(req, { mutating: false });
  if (g instanceof Response) return g;
  try {
    const p = pathSchema.parse(new URL(req.url).searchParams.get("path"));
    return ok({ ...(await readFile(p)) });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function PUT(req: Request) {
  const g = await guardRequest(req, { mutating: true });
  if (g instanceof Response) return g;
  try {
    const body = await readJson(req, putBody);
    const r = await writeFile(body.path, body.content, body.etag, { id: g.user.id });
    await auditChange(g.user, "files.write", r);
    return ok(publicWrite(r));
  } catch (e) {
    return errorResponse(e);
  }
}

/** DELETE /content?path=...&etag=... (etag may instead be sent as If-Match). Content-Type: application/json is still required. */
export async function DELETE(req: Request) {
  const g = await guardRequest(req, { mutating: true });
  if (g instanceof Response) return g;
  try {
    const sp = new URL(req.url).searchParams;
    const p = pathSchema.parse(sp.get("path"));
    const etag = etagSchema.parse(sp.get("etag") ?? (req.headers.get("if-match") ?? "").replace(/^W\//, "").replace(/"/g, ""));
    const r = await deleteFile(p, etag, { id: g.user.id });
    await auditChange(g.user, "files.delete", r);
    return ok({ path: r.path, deleted: true, versionId: r.version?.id ?? null });
  } catch (e) {
    return errorResponse(e);
  }
}
