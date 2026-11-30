import { z } from "zod";
import { EDITABLE_ROOTS } from "@/lib/file-editor/constants";
import { listTree } from "@/lib/file-editor/fs";
import { errorResponse, guardRequest, ok } from "@/lib/file-editor/http";

const query = z.object({ lazy: z.enum(["1", "true"]).optional(), dir: z.string().max(200).optional() });

export async function GET(req: Request) {
  const g = await guardRequest(req, { mutating: false });
  if (g instanceof Response) return g;
  try {
    const sp = new URL(req.url).searchParams;
    const q = query.parse({ lazy: sp.get("lazy") ?? undefined, dir: sp.get("dir") ?? undefined });
    const tree = await listTree({ lazy: !!q.lazy, dir: q.dir });
    return ok({ tree, roots: EDITABLE_ROOTS });
  } catch (e) {
    return errorResponse(e);
  }
}
