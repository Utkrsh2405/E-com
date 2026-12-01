import { z } from "zod";
import { listVersions } from "@/lib/file-editor/fs";
import { errorResponse, guardRequest, ok } from "@/lib/file-editor/http";

export async function GET(req: Request) {
  const g = await guardRequest(req, { mutating: false });
  if (g instanceof Response) return g;
  try {
    const p = z.string().min(1).max(200).parse(new URL(req.url).searchParams.get("path"));
    const versions = await listVersions(p);
    return ok({ path: p, versions: versions.map(({ id, time, bytes, sha256, userId, op }) => ({ id, time, bytes, sha256, userId, op })) });
  } catch (e) {
    return errorResponse(e);
  }
}
